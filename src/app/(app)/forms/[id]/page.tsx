"use client";

import { useParams } from "next/navigation";
import { FormBuilder } from "@/components/form-builder/form-builder";

export default function FormBuilderPage() {
  const { id } = useParams<{ id: string }>();
  return <FormBuilder key={id} formId={id} />;
}
