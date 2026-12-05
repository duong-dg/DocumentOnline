"use client";

import { useState } from "react";
import { searchKey } from "../../lib/search.mjs";

export default function WatcherPicker({people,initial}) {
  const [search,setSearch] = useState("");
  const [selected,setSelected] = useState(()=>new Set(initial.filter(id=>people.some(person=>person.id === id))));
  const needle = searchKey(search);
  const visible = new Set(people.filter(person=>searchKey(person.name).includes(needle)).map(person=>person.id));

  function toggle(id,checked) {
    setSelected(previous=>{
      const next = new Set(previous);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  return <fieldset className="check-set stack proposal-watcher-picker">
    <legend>Chọn người theo dõi</legend>
    <label>Tìm người theo dõi<input type="search" value={search} placeholder="Tên hoặc tên đăng nhập" autoComplete="off"
      onChange={event=>setSearch(event.target.value)}
      onKeyDown={event=>{if (event.key === "Enter" && !event.nativeEvent.isComposing) event.preventDefault();}} /></label>
    <small role="status">Đã chọn {selected.size} người{needle && ` · ${visible.size} kết quả`}</small>
    {visible.size === 0 && <p className="muted">{needle ? "Không tìm thấy người phù hợp." : "Chưa có người theo dõi khả dụng."}</p>}
    <div className="permission-list member-list">
      {people.map(person=><div key={person.id} hidden={!visible.has(person.id)}>
        <label className="permission"><input type="checkbox" name="watcher" value={person.id}
          checked={selected.has(person.id)} onChange={event=>toggle(person.id,event.target.checked)} /><span>{person.name}</span></label>
      </div>)}
    </div>
  </fieldset>;
}
