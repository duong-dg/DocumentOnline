import Link from "next/link";
import { documentsPath, userModules } from "../lib/modules.mjs";
import { NavIcon } from "./navigation";

export default function ModulePortal({user}) {
  const modules = {
    documents:{name:"Thư viện tài liệu",icon:"library",href:documentsPath(),summary:"Tra cứu và mở tài liệu bạn được cấp quyền xem."},
    proposals:{name:"Tờ trình",icon:"proposals",href:"/to-trinh",summary:"Lập đề xuất, xử lý lượt duyệt và theo dõi tiến độ."},
    tasks:{name:"Giao việc",icon:"tasks",href:"/giao-viec",summary:"Giao việc, theo dõi hạn và cập nhật tiến độ."}
  };
  return <section className="module-portal" aria-labelledby="select-module">
    <header className="module-portal-banner">
      <h2 id="select-module">Chọn phân hệ</h2>
    </header>
    {!userModules(user).length && <p className="empty muted">Tài khoản chưa được cấp quyền vào phân hệ nào.</p>}
    <ul className="module-grid">
      {userModules(user).map(key=>{
        const item = modules[key];
        return <li key={key}>
          <Link href={item.href} className={`module-card module-card-${key}`}>
            <span className="module-card-icon"><NavIcon view={item.icon} /></span>
            <h3>{item.name}</h3>
            <p>{item.summary}</p>
          </Link>
        </li>;
      })}
    </ul>
  </section>;
}
