"use client";

import { useEffect, useRef, useState } from "react";
import { searchKey } from "../../lib/search.mjs";

export default function AssigneePicker({people,initialAssignee="",departments,initialDepartment="",automatic=false,multiple=false}) {
  const [term,setTerm] = useState("");
  const [selected,setSelected] = useState(initialAssignee ? [initialAssignee] : []);
  const [department,setDepartment] = useState(initialDepartment);
  const search = useRef(null);
  const departmentInput = useRef(null);
  const needle = searchKey(term);
  const group = departments?.find(item=>item.id === department);
  const selectedPeople = selected.map(person=>people.find(candidate=>candidate.id===person)).filter(Boolean);
  const matches = people.filter(person=>!selected.includes(person.id) &&
    (!department || person.departments?.includes(department)) && searchKey(person.name).includes(needle));
  const room = !multiple || selected.length < 20;
  useEffect(()=>{
    search.current?.setCustomValidity(selected.length ? "" : "Chọn người thực hiện trong danh sách.");
    departmentInput.current?.setCustomValidity(automatic && department && !group?.lead ?
      "Phòng ban chưa có người nhận việc khả dụng." : "");
  },[selected.length,automatic,department,group]);
  function choose(person) {
    if (!room) return;
    setSelected(previous=>multiple ? [...previous,person] : [person]);
    setTerm("");
  }
  return <div className="stack">
    {departments && <label>Giao cho phòng ban<select ref={departmentInput} name="department" value={department} onChange={event=>{
      const value = event.target.value;
      setDepartment(value);
      setTerm("");
      if (value) setSelected(previous=>automatic ? [] : previous.filter(person=>
        people.find(candidate=>candidate.id === person)?.departments?.includes(value)));
    }}>
      <option value="">Giao trực tiếp cho cá nhân</option>
      {departments.map(group=><option key={group.id} value={group.id}>{group.name}</option>)}
    </select></label>}
    {automatic && department ? <p className="work-source" role="status"><strong>Người nhận việc của phòng ban</strong>
      {group?.lead ?? "Phòng ban chưa có người nhận việc khả dụng. Liên hệ quản trị viên để cấu hình."}</p> :
      <div className="stack work-person-picker">
        {selectedPeople.map(person=><input key={person.id} type="hidden" name="assignee" value={person.id} />)}
        <label>Người thực hiện<input ref={search} type="search" placeholder="Tìm theo tên, tên đăng nhập hoặc chức vụ" value={term}
          onChange={event=>setTerm(event.target.value)} onKeyDown={event=>{
            if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
            event.preventDefault();
            if (matches.length === 1) choose(matches[0].id);
          }} /></label>
        {selectedPeople.length > 0 && <ul className="item-list" aria-label="Người đã chọn">
          {selectedPeople.map(person=><li key={person.id}><span>{person.name}</span>
            <button type="button" className="compact" aria-label={"Bỏ "+person.name}
              onClick={()=>setSelected(previous=>previous.filter(value=>value!==person.id))}>Bỏ</button></li>)}
        </ul>}
        {multiple && <small role="status">Đã chọn {selected.length}/20 người. Mỗi người sẽ nhận một việc riêng.</small>}
        {matches.length && room ? <div className="work-person-options" role="group" aria-label="Kết quả tìm người thực hiện">
          {matches.slice(0,20).map(person=><button key={person.id} type="button" onClick={()=>choose(person.id)}>{person.name}</button>)}
        </div> : !matches.length && (needle || !selectedPeople.length) ? <small role="status">Không tìm thấy nhân viên phù hợp.</small> : null}
        {matches.length>20 && room && <small>Hiện 20 kết quả đầu. Gõ thêm để lọc.</small>}
      </div>}
  </div>;
}
