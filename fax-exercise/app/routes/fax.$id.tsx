import type { ActionFunctionArgs, LoaderFunctionArgs } from "@remix-run/node";
import { json, redirect } from "@remix-run/node";
import { Form, Link, useLoaderData } from "@remix-run/react";
import { prisma } from "~/lib/db";
import { classifyFax } from "~/lib/classifier";
import { fileFax } from "~/lib/filer";

export async function loader({ params }: LoaderFunctionArgs) {
  const fax = await prisma.fax.findUnique({
    where: { id: params.id },
    include: { patient: true },
  });
  if (!fax) throw new Response("Not found", { status: 404 });
  return json({ fax });
}

export async function action({ params, request }: ActionFunctionArgs) {
  const form = await request.formData();
  const intent = form.get("intent");
  if (intent === "classify" && params.id) {
    await classifyFax(params.id);
  } else if (intent === "file" && params.id) {
    await fileFax(params.id);
  }
  return redirect(`/fax/${params.id}`);
}

export default function FaxDetail() {
  const { fax } = useLoaderData<typeof loader>();
  const extraction = fax.aiExtractionRaw ? JSON.parse(fax.aiExtractionRaw) : null;
  const breakdown = fax.matchBreakdown ? JSON.parse(fax.matchBreakdown) : null;

  return (
    <main>
      <p><Link to="/">← Inbox</Link></p>
      <h1>Fax {fax.id.slice(0, 8)}</h1>
      <p className="muted">
        From {fax.senderName ?? "unknown"} · {new Date(fax.receivedAt).toLocaleString()}
      </p>

      <div className="row" style={{ marginBottom: "1rem" }}>
        <div>
          <span className={`tag ${fax.status === "ready" ? "ok" : ""}`}>{fax.status}</span>
          {fax.category ? <span className="tag">{fax.category}</span> : null}
          {fax.status === "filed" ? <span className="tag ok">FILED</span> : null}
          {fax.isUrgent ? <span className="tag urgent">URGENT</span> : null}
        </div>
        <Form method="post" style={{ display: "flex", gap: "0.5rem" }}>
          <button name="intent" value="classify" type="submit">
            {fax.aiExtractionRaw ? "Re-classify" : "Classify"}
          </button>
          {fax.patient && fax.status !== "filed" && (
            <button name="intent" value="file" type="submit">
              File to Chart
            </button>
          )}
        </Form>
      </div>

      <h2>Parsed fax text</h2>
      <div className="card">
        <pre>{fax.parsedText}</pre>
      </div>

      <h2>AI extraction</h2>
      {extraction ? (
        <div className="card">
          <pre>{JSON.stringify(extraction, null, 2)}</pre>
        </div>
      ) : (
        <p className="muted">Not classified yet. Click Classify.</p>
      )}

      <h2>Patient match</h2>
      {fax.patient ? (
        <div className="card">
          <div className="row">
            <strong>
              {fax.patient.firstName} {fax.patient.lastName}
            </strong>
            <span className="tag">score: {fax.matchScore}</span>
          </div>
          <p className="muted">DOB {fax.patient.dob} · {fax.patient.community ?? "no community"}</p>
          {breakdown ? <pre>{JSON.stringify(breakdown, null, 2)}</pre> : null}
        </div>
      ) : fax.matchScore ? (
        <div className="card">
          <p className="muted">
            Best candidate scored {fax.matchScore}, below auto-fill threshold.
          </p>
          {breakdown ? <pre>{JSON.stringify(breakdown, null, 2)}</pre> : null}
        </div>
      ) : (
        <p className="muted">Not matched yet.</p>
      )}
    </main>
  );
}
