import type { LoaderFunctionArgs } from "@remix-run/node";
import { json } from "@remix-run/node";
import { Link, useLoaderData } from "@remix-run/react";
import { prisma } from "~/lib/db";

export async function loader(_args: LoaderFunctionArgs) {
  const faxes = await prisma.fax.findMany({
    orderBy: { receivedAt: "desc" },
    include: { patient: true },
  });
  return json({ faxes });
}

export default function Inbox() {
  const { faxes } = useLoaderData<typeof loader>();
  return (
    <main>
      <h1>Fax Intake (Spike)</h1>
      <p className="muted">
        A rough prototype. Click a fax to see extraction + match results.
      </p>

      <div className="note">
        <strong>Heads up:</strong> this is not production code. It's a weekend exploration to
        prove the AI-assisted intake idea. Read the README for context on what the exercise is asking.
      </div>

      <h2>Inbox ({faxes.length})</h2>
      {faxes.length === 0 ? (
        <p className="muted">No faxes. Run <code>npm run setup</code> to seed.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Sender</th>
              <th>Received</th>
              <th>Status</th>
              <th>Category</th>
              <th>Patient</th>
              <th>Score</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {faxes.map((f: any) => (
              <tr key={f.id}>
                <td>{f.senderName ?? "—"}</td>
                <td>{new Date(f.receivedAt).toLocaleString()}</td>
                <td>
                  <span className={`tag ${f.status === "ready" ? "ok" : f.status === "exception" ? "warn" : ""}`}>
                    {f.status}
                  </span>
                  {f.isUrgent ? <span className="tag urgent">URGENT</span> : null}
                </td>
                <td>{f.category ?? "—"}</td>
                <td>{f.patient ? `${f.patient.firstName} ${f.patient.lastName}` : "—"}</td>
                <td>{f.matchScore ?? "—"}</td>
                <td><Link to={`/fax/${f.id}`}>view</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
