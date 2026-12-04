import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { day } from "../../../ui";
import { rows, viewer } from "../../../../lib/current";
import { moduleEnabled } from "../../../../lib/modules.mjs";
import { id } from "../../../../lib/manage.mjs";
import { branding } from "../../../../lib/branding.mjs";
import { proposalCode, proposalEvents, proposalStatuses } from "../../../../lib/proposals.mjs";
import PrintButton from "./print-button";
import { ProposalFieldValues } from "../../custom-fields";

export const dynamic = "force-dynamic";

export default async function ProposalPrintPage({params}) {
  if (!moduleEnabled("proposals")) notFound();
  const [user,path] = await Promise.all([viewer(),params]);
  if (!user || user.must_change_password) redirect("/");
  const proposal = id(path.id);
  if (!proposal) notFound();
  const [item] = await rows(`SELECT p.title,p.body,p.status,p.template_name,p.form_fields,p.form_values,e.display_name AS author
    FROM proposals p JOIN employees e ON e.id=p.author_id
    WHERE p.id=$1 AND can_view_proposal($2,p.id)`,[proposal,user.id]);
  if (!item) notFound();
  const [brand,route,events,files] = await Promise.all([
    branding(),
    rows(`SELECT r.stage,e.display_name FROM proposal_reviewers r JOIN employees e ON e.id=r.employee_id
      WHERE r.proposal_id=$1 AND can_view_proposal($2,r.proposal_id) ORDER BY r.stage`,[proposal,user.id]),
    rows(`SELECT h.id,h.event,h.review_stage,h.note,h.occurred_at,COALESCE(e.display_name,'Hệ thống') AS display_name,recipient.display_name AS delegate
      FROM proposal_events h LEFT JOIN employees e ON e.id=h.actor_id
      LEFT JOIN employees recipient ON recipient.id=h.delegate_id
      WHERE h.proposal_id=$1 AND can_view_proposal($2,h.proposal_id) ORDER BY h.id`,[proposal,user.id]),
    rows(`SELECT id,file_name FROM proposal_attachments
      WHERE proposal_id=$1 AND can_view_proposal($2,proposal_id) ORDER BY id`,[proposal,user.id])
  ]);
  return <main className="proposal-print">
    <div className="actions proposal-print-controls">
      <Link className="button secondary" href={"/to-trinh/" + proposal}>Về tờ trình</Link><PrintButton />
    </div>
    <article className="proposal-print-sheet">
      <header>
        <p className="proposal-print-brand">{brand.name}</p>
        <p>{proposalCode(proposal)} · {proposalStatuses[item.status]}</p>
        <h1>{item.title}</h1>
        <p>Người lập · {item.author}</p>
        {item.template_name && <p>Mẫu · {item.template_name}</p>}
      </header>
      <section><h2>Nội dung</h2><p className="proposal-copy">{item.body}</p></section>
      {item.form_fields.length > 0 && <section><h2>Thông tin theo mẫu</h2>
        <ProposalFieldValues fields={item.form_fields} values={item.form_values} /></section>}
      <section><h2>Luồng duyệt</h2><ol>{route.map(step => <li key={step.stage}>{step.display_name}</li>)}</ol></section>
      {files.length > 0 && <section><h2>Danh sách tệp đính kèm</h2><ul>{files.map(file=><li key={file.id}>{file.file_name}</li>)}</ul></section>}
      <section><h2>Lịch sử xử lý</h2><ol>
        {events.map(event=><li key={event.id}>
          <strong>{event.review_stage ? `${proposalEvents[event.event]} cấp ${event.review_stage}` : proposalEvents[event.event]}</strong>
          <span> · {event.display_name} · {day(event.occurred_at)}</span>
          {event.delegate && <p>Người nhận · {event.delegate}</p>}
          {event.note && <p className="proposal-copy">{event.note}</p>}
        </li>)}
      </ol></section>
    </article>
  </main>;
}
