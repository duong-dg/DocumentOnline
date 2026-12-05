"use client";

import { useEffect, useRef, useState } from "react";
import { searchKey } from "../../lib/search.mjs";

export default function ReviewerPicker({reviewers,initial,limit,required,departmentLead}) {
  const [selected,setSelected] = useState(initial);
  const [adding,setAdding] = useState(false);
  const [search,setSearch] = useState("");
  const searchInput = useRef(null);
  useEffect(()=>{
    if (adding) searchInput.current?.focus();
  },[adding]);
  const names = new Map(reviewers.map(person=>[person.id,person.name]));
  const available = reviewers.filter(person=>person.id !== departmentLead?.id && !selected.includes(person.id));
  const needle = searchKey(search);
  const matches = available.filter(person=>searchKey(person.name).includes(needle));
  const ordered = departmentLead ? [departmentLead.id,...selected] : selected;

  function add(person) {
    setSelected(previous=>[...previous,person]);
    setSearch("");
    setAdding(false);
  }
  return <div className="proposal-review-picker stack">
    <input type="hidden" name="reviewer" value={ordered[0] ?? ""} />
    {ordered.slice(1).map((person,index)=><input key={person} type="hidden" name={index === 0 ? "second_reviewer" : "reviewer_next"} value={person} />)}
    {ordered.length > 0 && <ul aria-label="Thứ tự duyệt">
      {departmentLead && <li><span>{departmentLead.name} <small>· Theo phòng ban</small></span></li>}
      {selected.map(person=><li key={person}>
        <span>{names.get(person) ?? "Tài khoản không còn khả dụng"}</span>
        <button type="button" className="secondary compact" aria-label={`Bỏ ${names.get(person) ?? "tài khoản khỏi luồng duyệt"}`}
          onClick={()=>setSelected(selected.filter(value=>value!==person))}>Bỏ</button>
      </li>)}
    </ul>}
    {ordered.length > 1 && <small>Người được thêm trước sẽ duyệt trước.</small>}
    {required && ordered.length === 0 && <small>Cần chọn người duyệt để lưu tờ trình.</small>}
    {ordered.length < limit && available.length > 0 && <>
      {!adding && <div><button type="button" className="secondary" onClick={()=>setAdding(true)}>Thêm người duyệt</button></div>}
      <div hidden={!adding}><div className="stack">
        <label>Tìm người duyệt<input ref={searchInput} type="search" value={search}
          placeholder="Tên hoặc tên đăng nhập" autoComplete="off" onChange={event=>setSearch(event.target.value)}
          onKeyDown={event=>{
            if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
            event.preventDefault();
            if (matches.length === 1) add(matches[0].id);
          }} /></label>
        {matches.length ? <label>Chọn người duyệt<select value="" onChange={event=>add(event.target.value)}>
          <option value="" disabled>Chọn người duyệt</option>
          {matches.map(person=><option key={person.id} value={person.id}>{person.name}</option>)}
        </select></label> : <small role="status">Không tìm thấy người duyệt phù hợp.</small>}
      </div></div>
    </>}
  </div>;
}
