import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Request, Response } from "express";
import type { z } from "zod";
import { authUser } from "../middlewares/auth.middleware";
import { decodeUploadName, matchesSignature, uploadRoot } from "../middlewares/upload.middleware";
import { ClaimDocument } from "../models/document.model";
import { FormVersion } from "../models/form.model";
import { indexFields } from "../../shared/form-engine";
import type { FormSchema } from "../../shared/types";
import { recordAudit } from "../services/audit.service";
import { loadClaimForUser } from "../services/claim/claim-context";
import { notifyUsers } from "../services/notification.service";
import { badRequest, conflict, forbidden, notFound } from "../utils/http-error";
import { created, ok } from "../utils/response";
import type { documentCommentBody, uploadDocumentBody, verifyDocumentBody } from "../validations/document.validation";

function discard(file?: Express.Multer.File) {
  if (file) fs.rm(file.path, { force: true }, () => undefined);
}

export async function uploadDocument(req: Request, res: Response) {
  const user = authUser(req);
  const file = req.file;
  try {
    if (!file) throw badRequest("Attach a file in the `file` field");
    const body = req.body as z.infer<typeof uploadDocumentBody>;
    const claim = await loadClaimForUser(user, String(req.params.id));
    if (["approved", "rejected", "withdrawn"].includes(claim.status)) throw conflict("Documents cannot be added to a closed claim");
    if (user.role === "customer" && !["draft", "info_requested"].includes(claim.status)) {
      throw conflict("You can add documents while the claim is a draft or when more information is requested");
    }
    if (!matchesSignature(file.path, file.mimetype)) throw badRequest("File content does not match its type");

    // Field-level rules configured in the form builder (allowed types / max size)
    if (body.fieldKey) {
      const version = await FormVersion.findById(claim.formVersionId).lean();
      const field = indexFields(version?.definition as FormSchema).get(body.fieldKey)?.field;
      if (!field || field.type !== "file") throw badRequest(`"${body.fieldKey}" is not a file field of this form`);
      const v = field.validation ?? {};
      if (v.allowedFileTypes?.length && !v.allowedFileTypes.includes(file.mimetype)) throw badRequest(`${field.label}: file type not allowed`);
      if (v.maxFileSizeMB && file.size > v.maxFileSizeMB * 1024 * 1024) throw badRequest(`${field.label}: file exceeds ${v.maxFileSizeMB} MB`);
    }

    const sha256 = createHash("sha256").update(fs.readFileSync(file.path)).digest("hex");
    const doc = await ClaimDocument.create({
      organizationId: claim.organizationId,
      claimId: claim._id,
      uploadedBy: user.id,
      uploadedByName: user.name,
      docType: body.docType,
      fieldKey: body.fieldKey ?? null,
      originalName: path.basename(decodeUploadName(file.originalname)).slice(0, 200),
      storedName: file.filename,
      mimeType: file.mimetype,
      size: file.size,
      sha256,
    });
    await recordAudit({ organizationId: claim.organizationId, actor: user, entityType: "document", entityId: doc._id, claimId: claim._id, action: "document.uploaded", summary: `Uploaded ${doc.originalName} (${doc.docType})` });
    return created(res, doc, "Document uploaded");
  } catch (error) {
    discard(file);
    throw error;
  }
}

async function loadDocument(req: Request) {
  const user = authUser(req);
  if (!user.organizationId) throw notFound("Document");
  const doc = await ClaimDocument.findOne({ _id: req.params.id, organizationId: user.organizationId });
  if (!doc) throw notFound("Document");
  // Re-use the claim access check: customers only reach documents of their own claims.
  const claim = await loadClaimForUser(user, String(doc.claimId));
  return { doc, claim, user };
}

export async function listDocuments(req: Request, res: Response) {
  const claim = await loadClaimForUser(authUser(req), String(req.params.id));
  const docs = await ClaimDocument.find({ organizationId: claim.organizationId, claimId: claim._id }).sort({ createdAt: -1 }).lean();
  return ok(res, docs);
}

/** Authorized download — files are never served statically. */
export async function downloadDocument(req: Request, res: Response) {
  const { doc } = await loadDocument(req);
  const filePath = path.join(uploadRoot, doc.storedName);
  if (!filePath.startsWith(uploadRoot) || !fs.existsSync(filePath)) throw notFound("File");
  res.setHeader("Content-Type", doc.mimeType);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Disposition", `${req.query.inline === "true" ? "inline" : "attachment"}; filename="${encodeURIComponent(doc.originalName)}"`);
  fs.createReadStream(filePath).pipe(res);
}

export async function verifyDocument(req: Request, res: Response) {
  const { doc, claim, user } = await loadDocument(req);
  if (user.role === "customer") throw forbidden();
  const body = req.body as z.infer<typeof verifyDocumentBody>;
  const previous = doc.status;
  doc.status = body.status;
  doc.verifiedBy = body.status === "pending" ? null : (user.id as unknown as typeof doc.verifiedBy);
  doc.verifiedByName = body.status === "pending" ? null : user.name;
  doc.verifiedAt = body.status === "pending" ? null : new Date();
  if (body.comment) doc.comments.push({ userId: user.id, name: user.name, role: user.role, text: body.comment, at: new Date() });
  await doc.save();

  await recordAudit({ organizationId: claim.organizationId, actor: user, entityType: "document", entityId: doc._id, claimId: claim._id, action: "document.verification_changed", summary: `${doc.originalName}: ${previous} → ${body.status}`, changes: [{ field: "status", from: previous, to: body.status }] });
  if (body.status === "rejected") {
    await notifyUsers([claim.customerId], { organizationId: claim.organizationId, type: "document_reviewed", title: `Document rejected on ${claim.claimNumber}`, message: `${doc.originalName}${body.comment ? `: ${body.comment}` : ""}`, claimId: claim._id });
  }
  return ok(res, doc, "Document status updated");
}

export async function addComment(req: Request, res: Response) {
  const { doc, claim, user } = await loadDocument(req);
  const { text } = req.body as z.infer<typeof documentCommentBody>;
  doc.comments.push({ userId: user.id, name: user.name, role: user.role, text, at: new Date() });
  await doc.save();
  await recordAudit({ organizationId: claim.organizationId, actor: user, entityType: "document", entityId: doc._id, claimId: claim._id, action: "document.commented", summary: `Comment on ${doc.originalName}` });
  return created(res, doc, "Comment added");
}
