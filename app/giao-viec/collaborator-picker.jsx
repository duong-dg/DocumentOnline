"use client";

import { useState } from "react";
import { searchKey } from "../../lib/search.mjs";

export default function CollaboratorPicker({people,initial,canRemove}) {
  const existing = new Set(initial.map(person=>person.id));
  const [selected,setSelected] = useState(()=>existing);
  const [term,setTerm] = useState("");
  const needle = searchKey(term);
  const matches = people.filter(person=>searchKey(person.name).includes(needle));
  function toggle(id,checked) {
    setSelected(previous=>{
      const next = new Set(previous);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }
  return <div className="stack">
    {[...selected].map(person=><input key={person} type="hidden" name="collaborator" value={person} />)}
    <label>Tìm người phối hợp<input type="search" placeholder="Tên, tên đăng nhập hoặc chức vụ" value={term}
      onChange={event=>setTerm(event.target.value)} onKeyDown={event=>{
        if (event.key === "Enter" && !event.nativeEvent.isComposing) event.preventDefault();
      }} /></label>
    <small role="status">Đã chọn {selected.size}/20 người</small>
    {matches.length ? <div className="permission-list member-list">
      {matches.map(person=><label key={person.id} className="permission">
        <input type="checkbox" checked={selected.has(person.id)}
          disabled={(selected.size >= 20 && !selected.has(person.id)) || (!canRemove && existing.has(person.id))}
          onChange={event=>toggle(person.id,event.target.checked)} /><span>{person.name}</span>
      </label>)}
    </div> : <p className="muted">Không tìm thấy người phù hợp.</p>}
  </div>;
}
