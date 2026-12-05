"use client";

import { useState } from "react";
import { searchKey } from "../../lib/search.mjs";

export default function AssigneePicker({people,initialAssignee="",departments,initialDepartment=""}) {
  const [term,setTerm] = useState("");
  const [selected,setSelected] = useState(initialAssignee);
  const [department,setDepartment] = useState(initialDepartment);
  const needle = searchKey(term);
  const matches = people.filter(person=>person.id === selected ||
    ((!department || person.departments?.includes(department)) && searchKey(person.name).includes(needle)));
  return <div className="stack">
    {departments && <label>Giao cho phòng ban<select name="department" value={department} onChange={event=>{
      const value = event.target.value;
      setDepartment(value);
      if (value && !people.find(person=>person.id === selected)?.departments?.includes(value)) setSelected("");
    }}>
      <option value="">Giao trực tiếp cho cá nhân</option>
      {departments.map(group=><option key={group.id} value={group.id}>{group.name}</option>)}
    </select></label>}
    {department && <small>Chọn người chịu trách nhiệm trong phòng ban hoặc đơn vị trực thuộc.</small>}
    <label>Tìm nhân viên<input type="search" placeholder="Tên, tên đăng nhập hoặc chức vụ" value={term}
      onChange={event=>setTerm(event.target.value)} onKeyDown={event=>{
        if (event.key === "Enter" && !event.nativeEvent.isComposing) event.preventDefault();
      }} /></label>
    <label>Người thực hiện chính<select name="assignee" required value={selected} onChange={event=>setSelected(event.target.value)}>
      <option value="" disabled>Chọn người thực hiện</option>
      {matches.map(person=><option key={person.id} value={person.id}>{person.name}</option>)}
    </select></label>
    {!matches.length && <small role="status">Không tìm thấy nhân viên phù hợp.</small>}
  </div>;
}
