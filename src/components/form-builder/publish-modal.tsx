"use client";

import { useEffect, useState } from "react";
import { Alert, Button, Field, Modal, Textarea } from "@/components/ui";

export function PublishModal({
  open,
  nextVersion,
  dirty,
  busy,
  serverErrors,
  serverMessage,
  onClose,
  onPublish,
}: {
  open: boolean;
  nextVersion: number;
  dirty: boolean;
  busy: boolean;
  serverErrors: string[];
  serverMessage: string;
  onClose: () => void;
  onPublish: (changelog: string) => void;
}) {
  const [changelog, setChangelog] = useState("");
  useEffect(() => {
    if (open) setChangelog("");
  }, [open]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Publish version ${nextVersion}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => onPublish(changelog)} loading={busy}>
            {dirty ? "Save & publish" : "Publish"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-muted">
          Version {nextVersion} becomes the form for <strong className="text-text">new</strong> claims. Claims already started keep the version they were created with.
        </p>
        {dirty && <Alert tone="warning">Your unsaved changes will be saved first.</Alert>}
        <Field label="What changed?" hint="Shown in the version history." htmlFor="changelog">
          <Textarea id="changelog" maxLength={500} placeholder="e.g. Added towing receipt upload for accidents" value={changelog} onChange={(e) => setChangelog(e.target.value)} />
        </Field>
        {(serverMessage || serverErrors.length > 0) && (
          <Alert tone="danger" title={serverMessage || "Publishing failed"}>
            {serverErrors.length > 0 && (
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs">
                {serverErrors.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            )}
          </Alert>
        )}
      </div>
    </Modal>
  );
}
