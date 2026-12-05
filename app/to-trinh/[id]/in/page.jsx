import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import QRCode from "qrcode";
import { day } from "../../../ui";
import { rows, viewer } from "../../../../lib/current";
import { canUseModule, moduleEnabled } from "../../../../lib/modules.mjs";
import { id } from "../../../../lib/manage.mjs";
import { branding } from "../../../../lib/branding.mjs";
import { origin } from "../../../../lib/auth.mjs";
import { proposalCode, proposalEvents, proposalStatuses } from "../../../../lib/proposals.mjs";
import { proposalHistory } from "../../../../lib/proposal-history.mjs";
import { proposalPriorities } from "../../../../lib/proposal-priority.mjs";
import PrintButton from "./print-button";
import { ProposalFieldValues } from "../../custom-fields";

export const dynamic = "force-dynamic";

export default async function ProposalPrintPage({params}) {
  if (!moduleEnabled("proposals")) notFound();
  const [user,path] = await Promise.all([viewer(),params]);
  const proposal = id(path.id);
  if (!proposal) notFound();
  const detailPath = "/to-trinh/" + proposal;
  if (!user || user.must_change_password) redirect("/?next="+encodeURIComponent(detailPath+"/in"));
  if (!canUseModule(user,"proposals")) notFound();
  const [item] = await rows(`SELECT p.title,p.body,p.status,p.priority,p.template_name,p.form_fields,p.form_values,p.author_id,p.updated_at,concat_ws(' · ',e.display_name,e.job_title) AS author
    FROM proposals p JOIN employees e ON e.id=p.author_id
    WHERE p.id=$1 AND ($3::boolean OR can_view_proposal($2,p.id))`,[proposal,user.id,user.role === "admin"]);
  if (!item) notFound();
  const [brand,route,events,files,qr] = await Promise.all([
    branding(),
    rows(`SELECT r.stage,e.id,concat_ws(' · ',e.display_name,e.job_title) AS label FROM proposal_reviewers r JOIN employees e ON e.id=r.employee_id
      WHERE r.proposal_id=$1 ORDER BY r.stage,e.id`,[proposal]),
    proposalHistory(proposal,user.id),
    rows(`SELECT id,file_name FROM proposal_attachments
      WHERE proposal_id=$1 AND removed_at IS NULL AND can_view_proposal($2,proposal_id) ORDER BY id`,[proposal,user.id]),
    QRCode.toString(new URL(detailPath,origin()).href,{type:"svg",margin:4})
  ]);
  const reviewGroups = Map.groupBy(route,step=>step.stage);
  return <main className="proposal-print">
    <div className="actions proposal-print-controls">
      <Link className="button secondary" href={detailPath}>Về tờ trình</Link><PrintButton />
    </div>
    <article className="proposal-print-sheet">
      <header>
        <div className="proposal-print-header">
          <div><p className="proposal-print-brand">{brand.name}</p>
            <p className="proposal-print-code">{proposalCode(proposal)} · {proposalStatuses[item.status]}</p>
            <h1>{item.title}</h1>
          </div>
          <figure className="proposal-print-qr">
            <Link href={detailPath}><img src={`data:image/svg+xml;base64,${Buffer.from(qr).toString("base64")}`} width="108" height="108"
              alt={`Mở tờ trình ${proposalCode(proposal)}`} /></Link>
            <figcaption>Quét để mở tờ trình</figcaption>
          </figure>
        </div>
        <dl className="proposal-print-meta">
          <div><dt>Người lập</dt><dd>{item.author}</dd></div>
          <div><dt>Cập nhật</dt><dd>{day(item.updated_at)}</dd></div>
          <div><dt>Mức ưu tiên</dt><dd>{proposalPriorities[item.priority]}</dd></div>
          {item.template_name && <div><dt>Mẫu tờ trình</dt><dd>{item.template_name}</dd></div>}
        </dl>
      </header>
      <section><h2>Nội dung</h2><p className="proposal-copy">{item.body}</p></section>
      {item.form_fields.length > 0 && <section><h2>Thông tin theo mẫu</h2>
        <ProposalFieldValues fields={item.form_fields} values={item.form_values} /></section>}
      {route.length > 0 && <section><h2>Người duyệt</h2><ul>{[...reviewGroups].map(([stage,people])=>
        <li key={stage}>{people.map(person=>person.label).join(", ")}{people.length > 1 && " · Duyệt song song"}</li>)}</ul></section>}
      {files.length > 0 && <section><h2>Danh sách tệp đính kèm</h2><ul>{files.map(file=><li key={file.id}>{file.file_name}</li>)}</ul></section>}
      {events.length > 0 && <section><h2>{item.author_id === user.id ? "Lịch sử xử lý" : "Lịch sử lượt gửi hiện tại"}</h2><ul className="proposal-print-history">
        {events.toReversed().map(event=><li key={event.id}>
          <strong>{event.review_stage ? `${proposalEvents[event.event]} cấp ${event.review_stage}` : proposalEvents[event.event]}</strong>
          <span> · {event.display_name} · {day(event.occurred_at)}</span>
          {event.delegate && <p>Người nhận · {event.delegate}</p>}
          {event.previous_reviewer && <p>Người được thay · {event.previous_reviewer}</p>}
          {event.note && <p className="proposal-copy">{event.note}</p>}
        </li>)}
      </ul></section>}
    </article>
  </main>;
}
