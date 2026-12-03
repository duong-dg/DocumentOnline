"use client";

import { useEffect, useRef, useState } from "react";

const roles = { admin:"Quản trị viên", uploader:"Người tải lên", employee:"Nhân viên" };

export default function MemberPicker({employees,departments,enabled}) {
  const [selected,setSelected] = useState(() => new Set(enabled));
  const [department,setDepartment] = useState("");
  const [role,setRole] = useState("");
  const [search,setSearch] = useState("");
  const allRef = useRef(null);
  const needle = search.trim().toLocaleLowerCase("vi");
  const visible = employees.filter(user =>
    (user.active || selected.has(user.id)) &&
    (!department || user.ancestors?.includes(department)) &&
    (!role || user.role === role) &&
    (!needle || user.name.toLocaleLowerCase("vi").includes(needle)));
  const selectable = visible.filter(user => user.active);
  const visibleChecked = selectable.filter(user => selected.has(user.id)).length;
  const allChecked = selectable.length > 0 && visibleChecked === selectable.length;
  useEffect(() => {
    if (allRef.current) allRef.current.indeterminate = visibleChecked > 0 && !allChecked;
  },[visibleChecked,allChecked]);

  function toggle(ids, checked) {
    setSelected(previous => {
      const next = new Set(previous);
      for (const userId of ids) {
        if (checked) next.add(userId);
        else next.delete(userId);
      }
      return next;
    });
  }

  return <fieldset className="check-set member-picker"><legend>Thành viên</legend>
    {[...selected].map(userId => <input key={userId} type="hidden" name="employee" value={userId} />)}
    <div className="settings member-filters">
      <label>Tìm người<input type="search" value={search} onChange={event => setSearch(event.target.value)} /></label>
      <label>Phòng ban<select value={department} onChange={event => setDepartment(event.target.value)}>
        <option value="">Tất cả phòng ban</option>{departments.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>
      <label>Vai trò<select value={role} onChange={event => setRole(event.target.value)}>
        <option value="">Tất cả vai trò</option>{Object.entries(roles).map(([value,label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
    </div>
    <div className="member-toolbar">
      <label className="permission"><input type="checkbox" ref={allRef} checked={allChecked} disabled={!selectable.length}
        onChange={event => toggle(selectable.map(user => user.id),event.target.checked)} /> Chọn tất cả theo bộ lọc</label>
      <span className="muted" role="status">Đã chọn {selected.size} người · Hiện {visible.length} người</span>
    </div>
    {visible.length ? <div className="permission-list member-list">{visible.map(user => <label key={user.id} className="permission">
      <input type="checkbox" checked={selected.has(user.id)} onChange={event => toggle([user.id],event.target.checked)} />
      <span>{user.name}<small>{user.path || "Chưa gán phòng ban"} · {roles[user.role]}{!user.active && " · Đã khóa"}</small></span>
    </label>)}</div> : <p className="muted">Không có người phù hợp.</p>}
  </fieldset>;
}
