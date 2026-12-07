"use client";

import { useState } from "react";
import { FlaskConical, RotateCcw } from "lucide-react";
import { validateSubmission, type SubmissionResult } from "@shared/form-engine";
import type { FormSchema } from "@shared/types";
import { FormRenderer, type FormValue } from "@/components/form-renderer";
import { Alert, Button, Card, CardHeader, Tabs } from "@/components/ui";

/** Renders the unsaved draft exactly as customers will see it, with the shared validator. */
export function PreviewPanel({ schema }: { schema: FormSchema }) {
  const [value, setValue] = useState<FormValue>({});
  const [result, setResult] = useState<SubmissionResult | null>(null);
  const [mode, setMode] = useState<"stepper" | "all" | "answers">("stepper");

  const testSubmit = () => setResult(validateSubmission(schema, value));
  const errorCount = result ? Object.keys(result.errors).length : 0;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <Card>
        <CardHeader
          title="Customer preview"
          description="Uses your current (unsaved) draft. Uploads are disabled in preview."
          actions={
            <Button type="button" size="sm" variant="ghost" onClick={() => {
                setValue({});
                setResult(null);
              }}>
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </Button>
          }
        />
        <div className="px-4">
          <Tabs
            value={mode}
            onChange={setMode}
            tabs={[
              { value: "stepper", label: "Step by step" },
              { value: "all", label: "All sections" },
              { value: "answers", label: "Answer summary" },
            ]}
          />
        </div>
        <div className="p-4 sm:p-6">
          <FormRenderer
            schema={schema}
            value={value}
            onChange={setValue}
            errors={result?.errors}
            readOnly={mode === "answers"}
            mode={mode === "all" ? "all" : "stepper"}
            onSubmit={testSubmit}
            submitLabel="Test submit"
          />
        </div>
      </Card>

      <div className="space-y-3">
        <Card>
          <CardHeader title="Test submission" description="Runs the same validation the API uses." />
          <div className="space-y-3 p-4">
            <Button type="button" className="w-full" onClick={testSubmit}>
              <FlaskConical className="h-4 w-4" /> Test submit
            </Button>
            {result &&
              (result.valid ? (
                <Alert tone="success" title="Submission is valid">
                  Claim amount: {result.claimAmount ?? <em>none — mark a field as the claim amount</em>}
                </Alert>
              ) : (
                <Alert tone="danger" title={`${errorCount} validation error${errorCount > 1 ? "s" : ""}`}>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs">
                    {Object.entries(result.errors).map(([key, message]) => (
                      <li key={key}>
                        <code>{key}</code>: {message}
                      </li>
                    ))}
                  </ul>
                </Alert>
              ))}
          </div>
        </Card>
        <Card>
          <CardHeader title="Data that would be stored" />
          <pre className="max-h-80 overflow-auto p-4 text-xs text-muted">{JSON.stringify(result?.data ?? value, null, 2)}</pre>
        </Card>
      </div>
    </div>
  );
}
