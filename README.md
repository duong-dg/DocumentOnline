# Document Online

Next.js App Router, PostgreSQL 17 và Docker Compose. Bản cài mới cho mạng nội bộ.

## Phát hành bản thương mại

Dùng `Dockerfile.release` để phát hành gói `proposals`, `documents`, `tasks` hoặc `suite`. Gói đơn lẻ loại bỏ trang, API chuyên biệt và phần triển khai chính của phân hệ còn lại trước khi biên dịch. Image chỉ cần bản build standalone, tài nguyên tĩnh và tập lệnh vận hành. Migration vẫn dùng lược đồ chung để nâng gói trên cùng cơ sở dữ liệu. Giữ repo và quy trình build bên nhà cung cấp.

Tạo khóa Ed25519 một lần trong thư mục quản lý khóa nằm ngoài checkout. Chỉ đưa khóa công khai vào bước build. Giữ khóa riêng ở máy phát hành.

```bash
umask 077
openssl genpkey -algorithm ED25519 -out /secure/document-online-private.pem
openssl pkey -in /secure/document-online-private.pem -pubout -out /secure/document-online-public.pem
```

Build và đẩy gói vào registry riêng. Thay tên registry bằng địa chỉ của bạn.

```bash
docker build -f Dockerfile.release \
  --build-arg EDITION=proposals \
  --build-arg LICENSE_PUBLIC_KEY="$(base64 -w0 /secure/document-online-public.pem)" \
  -t registry.example.com/document-online/proposals:1.0.0 .
docker push registry.example.com/document-online/proposals:1.0.0
```

Dùng địa chỉ đầy đủ kèm digest `@sha256:…` do registry trả về. Ký đúng địa chỉ đó và giữ file chữ ký đi cùng thông tin phát hành. Bên nhận dùng khóa công khai đã được cung cấp qua kênh tin cậy để xác minh trước khi triển khai.

```bash
node scripts/release-signature.mjs sign /secure/document-online-private.pem "$RELEASE_IMAGE_WITH_DIGEST" release.sig
node scripts/release-signature.mjs verify document-online-public.pem "$RELEASE_IMAGE_WITH_DIGEST" release.sig
```

Cấp một giấy phép cho mỗi mã bản cài. Dùng ngày dạng `YYYY-MM-DD` để hết hạn vào lúc 00:00 giờ Việt Nam của ngày đó, hoặc dùng `perpetual`.

```bash
node scripts/issue-license.mjs /secure/document-online-private.pem hml-vm-001 "Khách hàng mẫu" proposals 2027-01-01 document-online.lic
```

Bàn giao `compose.release.yaml`, file giấy phép và thông tin xác minh image. Trên máy khách, cấu hình `DOCUMENT_RELEASE_IMAGE` bằng địa chỉ kèm digest, `DOCUMENT_INSTALLATION_ID` bằng mã cấp license và `DOCUMENT_LICENSE_PATH` bằng đường dẫn tuyệt đối tới file. File phải đọc được từ container. Dùng các biến kết nối và HTTPS ở mục cài đặt bên dưới. Khởi động với `docker compose -f compose.release.yaml up -d`. Tạo admin lần đầu bằng `docker compose -f compose.release.yaml run --rm -T migrate node operations/scripts/create-admin.mjs` và nhập mật khẩu qua stdin.

Khi gia hạn, thay file giấy phép rồi tạo lại container `app` và worker nhắc duyệt nếu đang bật. Trạng thái hiển thị trong **Quản trị chung → Giấy phép**. Nếu giấy phép thiếu, sai chữ ký, sai mã bản cài hoặc hết hạn, ứng dụng khóa các phân hệ và giữ dữ liệu để mở lại khi có license hợp lệ. Mã bản cài là mã quản lý do bạn cấp. Quản trị viên có toàn quyền máy chủ vẫn có thể sao chép cấu hình hoặc sửa chương trình đã nhận. Phần bảo vệ phân hệ chưa bán đến từ việc không đưa phần triển khai đó vào gói.

## Bật phân hệ Giao việc

Bản cài thường bật Giao việc bằng `ENABLED_MODULES=tasks` hoặc thêm `tasks` vào danh sách hiện có. Đặt `DEFAULT_MODULE=portal` để chọn phân hệ sau đăng nhập, hoặc `DEFAULT_MODULE=tasks` nếu Giao việc là màn hình chính. Bản thương mại dùng gói `tasks` hoặc `suite` và giấy phép có quyền `tasks`. Giấy phép Suite đã phát hành trước khi có Giao việc vẫn mở các phân hệ ghi trong giấy phép.

Quản trị viên cấp **Giao việc** tại **Quản trị chung → Nhân viên → Phân quyền** cho người cần nhận việc. Bật **Cho phép giao việc cho người khác** cho người được tạo việc. Người thực hiện chính chuyển trạng thái **Chờ làm → Đang làm → Hoàn thành**. Hệ thống gửi thông báo khi nhận việc và khi công việc hoàn thành.

Người giao và người thực hiện có thể trao đổi trong từng việc. Người giao có quyền giao việc có thể đổi hạn hoặc bàn giao việc đang mở. Sau bàn giao, người mới nhận được thông báo và xem được nội dung trao đổi để tiếp tục, còn tài khoản cũ mất quyền nếu không phải người giao. Người thực hiện có thể ghi kết quả khi hoàn thành. Lịch sử lưu người thao tác và thời điểm đổi hạn, bàn giao hoặc chuyển trạng thái.

Trong **Quản trị chung → Phòng ban**, cấu hình **Người nhận việc của phòng ban**. Khi giao theo phòng ban, hệ thống gửi thẳng đến tài khoản đó. Người nhận có thể chia việc cho nhân viên thuộc phòng ban hoặc phòng ban trực thuộc. Việc của phòng ban chỉ được hoàn thành khi các việc đã chia hoàn thành. Khi giao trực tiếp cho nhiều người, mỗi người nhận một việc và cập nhật tiến độ riêng.

Quyền xem chi tiết công việc chỉ cấp cho người giao, người thực hiện và người phối hợp được thêm. Người phối hợp thấy việc ở mục **Phối hợp**, có thể trao đổi và nhận thông báo. Người giao có thể bật quyền để người thực hiện chính thêm người phối hợp hoặc bàn giao cho người khác. Quyền đổi hạn, đổi phòng ban và bỏ người phối hợp thuộc về người giao.

Từ tờ trình đã duyệt, người có quyền giao việc có thể chọn **Giao thực hiện**. Liên kết tờ trình chỉ hiện khi tài khoản cũng có quyền xem hồ sơ đó.

## Bật phân hệ Tờ trình

Thêm hai biến vào `.env` của từng đơn vị rồi chạy các bước cập nhật và migration bên dưới. Khi chưa cấu hình, app tiếp tục mở Thư viện tài liệu.

| Gói | ENABLED_MODULES | DEFAULT_MODULE |
| --- | --- | --- |
| Tài liệu | `documents` | `documents` |
| Tờ trình | `proposals` | `proposals` |
| Tài liệu và Tờ trình | `documents,proposals` | `portal`, `documents` hoặc `proposals` |

Khi bật nhiều phân hệ, mở **Trang chủ** từ menu để chọn phân hệ. Đặt `DEFAULT_MODULE=portal` để mở trang này ngay sau khi đăng nhập. Khi chỉ bật một phân hệ, đăng nhập xong sẽ mở thẳng phân hệ đó. Các phân hệ dùng cùng tài khoản và hộp thông báo trên một tên miền.

Trong **Nhân viên → Phân quyền → Quyền vào phân hệ**, chọn Thư viện và Tờ trình theo từng tài khoản. Tài khoản cũ giữ quyền vào các phân hệ đang bật sau nâng cấp. Tài khoản quản trị giữ quyền vào các phân hệ đang bật để quản lý. Quyền vào phân hệ áp dụng cùng với quyền xem từng hồ sơ hoặc tài liệu.

Tờ trình ở `/to-trinh`. Trong **Nhân viên → Phân quyền**, quản trị viên có thể bật **Cho phép duyệt tờ trình** cho từng tài khoản. Quản trị viên cũng có thể được chọn làm người duyệt. Người lập chọn từ 1 đến 8 cấp duyệt theo thứ tự. Các cấp phải là những người khác nhau và khác người lập. Người duyệt chỉ nhận hồ sơ khi đến lượt. Nếu bị trả lại hoặc thu hồi, lần gửi sau bắt đầu lại ở cấp 1. Nội dung mỗi lần gửi và lịch sử theo cấp được lưu.

Trong **Quản lý mẫu**, chọn **Sao chép** để tạo mẫu mới từ nội dung, các trường và luồng duyệt của mẫu có sẵn. Bản sao được lưu ở trạng thái ngưng dùng. Mở bản sao để kiểm tra và bật sử dụng khi sẵn sàng. Thao tác sao chép được ghi trong Nhật ký.

Trong mẫu đã khóa luồng, mục **Duyệt song song** gộp một nhóm người cuối trong danh sách duyệt cố định vào cùng cấp. Chọn yêu cầu **Tất cả đồng ý** hoặc **Một người đồng ý**. Trong lúc cấp đang mở, người đến lượt có thể trả lại hoặc từ chối để dừng lượt duyệt. Các cấp theo điều kiện xử lý sau cấp cố định.

**Tờ trình → Điều phối** dành cho quản trị viên. Trang này liệt kê mã hồ sơ, cấp và người duyệt không khả dụng ở cấp hiện tại hoặc sắp tới. Thay người duyệt cần lý do và được ghi vào lịch sử hồ sơ. Quyền điều phối không cấp quyền đọc nội dung hoặc tệp của tờ trình.

Người duyệt có thể **Trả lại để sửa** hoặc **Từ chối**. Cả hai thao tác yêu cầu lý do. Từ chối kết thúc luồng duyệt của hồ sơ, thông báo cho người lập và người theo dõi, đồng thời lưu lý do trong chi tiết và bản in. Báo cáo và Excel có trạng thái **Đã từ chối**.

Người lập có thể chọn **Hủy tờ trình** đối với bản nháp, hồ sơ chờ duyệt hoặc đã trả lại khi chưa từng được cấp nào duyệt. Sau khi có cấp duyệt, quản trị viên phải cấp quyền **Cho phép hủy tờ trình của mình sau khi đã có cấp duyệt** trong **Nhân viên → Phân quyền**. Điều kiện này vẫn áp dụng nếu hồ sơ đã thu hồi rồi gửi lại. Hủy yêu cầu lý do và đóng hồ sơ để tra cứu. Nếu hồ sơ đang được chia sẻ, những người có quyền xem nhận thông báo hủy. Bản nháp bị hủy vẫn chỉ người lập xem được. Dùng **Thu hồi về bản nháp** khi cần sửa và gửi lại.

Người lập có thể chọn **Tạo từ tờ trình này** để dùng lại tiêu đề, nội dung và các giá trị còn khớp với mẫu gốc đang hoạt động. Bản nháp mới áp dụng cấu hình hiện tại của mẫu. Nếu mẫu gốc ngưng dùng, người lập chọn mẫu thay thế trước khi lưu. Tệp, lịch sử và người theo dõi của hồ sơ gốc cần được xử lý riêng. Liên kết về tờ trình gốc hiển thị cho người lập.

Người lập có thể thêm tối đa 30 người theo dõi, khác người lập và người duyệt. Họ xem hồ sơ cùng tệp đính kèm trong tab **Theo dõi** sau khi hồ sơ được gửi. Mỗi hồ sơ có tối đa 10 tệp. Tài liệu tối đa 20 MB mỗi tệp. Ảnh PNG, JPEG và WebP tối đa 10 MB mỗi tệp và có thể xem trực tiếp trong hồ sơ.

Tìm tờ trình theo mã như `TT-000123` hoặc tiêu đề có dấu hay không dấu. Dùng bộ lọc trạng thái và tab **Đã xử lý** để tra lại hồ sơ đã duyệt hoặc trả lại. Nút **In / PDF** trong chi tiết mở bản in có nội dung, luồng duyệt, lịch sử và danh sách tệp đính kèm. Bản in vẫn yêu cầu quyền xem hồ sơ.

Trong **Tờ trình → Báo cáo**, xem số hồ sơ theo trạng thái, lọc theo ngày cập nhật và tình trạng quá hạn. Báo cáo chỉ tính các tờ trình tài khoản hiện tại có quyền xem. **Xuất Excel** dùng cùng bộ lọc, tối đa 2.000 hồ sơ mỗi tệp, gồm thông tin tra cứu và tiến độ. Nội dung chi tiết và tệp đính kèm vẫn được truy cập trong từng hồ sơ.

Trong danh sách và báo cáo, chọn **Mẫu tờ trình** hoặc **Tờ trình tự soạn** để lọc. Bộ lọc dựa trên mẫu gắn với hồ sơ, kể cả mẫu đã đổi tên hoặc ngưng dùng, và chỉ hiện những mẫu của hồ sơ bạn có quyền xem. Excel có cột **Mẫu tờ trình** theo tên đã lưu trong từng hồ sơ. Quản trị viên có thể mở báo cáo theo mẫu từ **Quản lý mẫu**.

Người lập chọn **Bình thường**, **Gấp** hoặc **Khẩn** trong bản nháp. **Chờ tôi duyệt** xếp hồ sơ quá hạn lên trước, rồi theo mức ưu tiên và hạn gần nhất trong từng nhóm. Danh sách và báo cáo có bộ lọc ưu tiên. Mức ưu tiên được ghi vào bản in, Excel và lịch sử của mỗi lần gửi.

Trong **Quản trị chung → Nhật ký**, chọn **Tải tệp tờ trình** hoặc nhập mã tờ trình để tra các lượt máy chủ cấp tệp tải xuống. Bản ghi có thời gian, người tải, mã tờ trình và số tệp, kể cả sau khi tệp được gỡ. Xem ảnh trực tiếp và yêu cầu chỉ đọc thông tin tệp không tạo lượt tải.

Từ lần gửi duyệt đầu tiên sau khi cập nhật, hệ thống lưu danh sách tệp theo từng lượt gửi. Khi thay hoặc gỡ tệp, người lập vẫn tải lại đúng tệp cũ trong **Lịch sử xử lý → Nội dung lúc gửi**. Người duyệt và người theo dõi tải các tệp đang có trong hồ sơ. Các tệp lịch sử được tính vào dung lượng sao lưu.

Trong **Tờ trình → Quản lý mẫu**, quản trị viên có thể lưu tên mẫu, tiêu đề gợi ý và nội dung soạn sẵn. Khi lập tờ trình, chọn mẫu và bấm **Điền mẫu** trước khi nhập nội dung. Sửa hoặc ngưng dùng mẫu chỉ áp dụng cho lần tạo mới. Tờ trình đã lưu giữ tên mẫu và nội dung của mình.

Trong **Trường nhập liệu**, thêm tối đa 12 trường cho mỗi mẫu, gồm văn bản ngắn hoặc dài, số, ngày, danh sách chọn và Có/Không. Có thể lưu nháp khi chưa điền trường bắt buộc. Hệ thống kiểm tra các trường này trước khi gửi duyệt. Hồ sơ lưu riêng định nghĩa trường và giá trị của từng lần gửi. Bản in hiển thị các giá trị hiện hành.

Sau khi gửi tờ trình, mọi người có quyền xem hồ sơ có thể dùng mục **Trao đổi** để hỏi và phản hồi. Hệ thống lưu người gửi và thời gian. Người duyệt và người theo dõi xem lịch sử xử lý và trao đổi của lượt gửi hiện tại. Người lập có thể tra lại các lượt trước. Biểu mẫu trao đổi mở từ lượt cũ cần tải lại khi hồ sơ đã gửi duyệt lần mới. Thông báo chỉ gửi cho người đang được phép xem.

Khi nâng cấp từ phiên bản chưa lưu lượt gửi cho từng trao đổi, các tin cũ của hồ sơ đã gửi nhiều lần chỉ hiển thị với người lập vì không có dữ liệu để xác định chắc chắn tin thuộc lượt nào.

Mỗi mẫu cũng có thể đặt danh sách duyệt, người theo dõi mặc định và hạn từ 1 đến 720 giờ cho mỗi cấp. Người lập có thể sửa danh sách gợi ý trước khi lưu. Tờ trình lưu riêng luồng đã chọn và số giờ của mẫu tại thời điểm lập. Đồng hồ bắt đầu khi hồ sơ đến từng cấp, và bắt đầu lại khi chuyển cấp. Trong danh sách, chọn **Quá hạn** để lọc các hồ sơ chờ duyệt đã qua hạn.

Trong **Phòng ban → Sửa**, admin chọn người duyệt tờ trình cho phòng ban. Để trống để áp dụng cấu hình của cấp trên gần nhất đã chỉ định. Trong **Quản lý mẫu**, bật **Dùng người duyệt của phòng ban làm cấp đầu tiên** để lấy người này làm cấp 1 và nối các cấp đã chọn phía sau. Bật **Khóa luồng duyệt theo mẫu** để giữ toàn bộ danh sách và thứ tự. Cấp cố định theo phòng ban và luồng đã khóa chặn bàn giao. Hồ sơ đã lập giữ quy trình lúc tạo. Nếu người duyệt cố định mất quyền, admin cần cập nhật cấu hình trước khi lập hồ sơ mới.

Để thêm cấp duyệt theo điều kiện, bật khóa luồng, chọn ít nhất một cấp duyệt luôn có và tạo một trường kiểu **Số** với **Bắt buộc khi gửi duyệt**. Trong **Cấp duyệt theo điều kiện**, chọn trường, cách so sánh, ngưỡng và người duyệt. Ví dụ, thêm kế toán trưởng khi **Chi phí** từ **50000000** trở lên. Các cấp khớp được nối vào cuối theo thứ tự khai báo. Tổng số cấp cả cố định và theo điều kiện tối đa 8, mỗi cấp một người khác nhau. Bản nháp hiển thị luồng đã tính sau mỗi lần lưu và giữ cấu hình điều kiện gốc của mẫu.

Người đang giữ lượt duyệt có thể **Bàn giao lượt duyệt** cho người có quyền duyệt nằm ngoài luồng và danh sách theo dõi hiện tại. Cấp duyệt và hạn vẫn tiếp tục. Người nhận mới và người lập nhận thông báo. Lịch sử ghi người bàn giao, người nhận và lý do. Quyền xem và xử lý của người bàn giao kết thúc khi lượt duyệt được chuyển.

Người lập có thể bấm **Nhắc duyệt** khi tờ trình đang chờ. Cùng một lượt duyệt giới hạn một lần nhắc trong 24 giờ. Khi bật nhắc tự động, hệ thống kiểm tra mỗi 5 phút và gửi tối đa một thông báo quá hạn cho mỗi lượt được giao, vẫn áp dụng giới hạn 24 giờ. Thông báo hiện trong app và lịch sử hồ sơ.

Sau khi cập nhật và chạy migration, bật nhắc tự động trên VM bằng:

```bash
docker compose --profile proposal-reminders up -d --no-deps --force-recreate proposal-reminders
```

Khi cập nhật app lần sau, chạy lại lệnh trên nếu đơn vị dùng nhắc tự động để dịch vụ lấy cùng image mới.

## Chức năng và phạm vi quyền

- Quản trị viên cấp tài khoản, tạo phòng ban, quản lý nhóm, cấp quyền, xem nhật ký và khôi phục tài liệu. Hệ thống không có chức năng đăng ký công khai.
- Vai trò **Người tải lên** được đưa tệp lên thư viện, tải phiên bản mới cho tài liệu do mình tải lên nếu vẫn có quyền xem. Thư mục nhận được qua cấp quyền người dùng hoặc nhóm mới xuất hiện trong form của người tải lên.
- Nhân viên xem và tải bản hiện hành của tài liệu được cấp quyền. Quản trị viên có quyền xem tài liệu có thể truy cập phiên bản cũ. Quyền có thể được cấp qua cá nhân, phòng ban và cấp dưới, nhóm hoặc toàn bộ nhân viên đang hoạt động.
- Upload cấp quyền riêng cho người tải lên và các tài khoản quản trị đang hoạt động vào thời điểm đó. Có thể thu hồi các quyền trực tiếp này từ trang **Phân quyền**. Quản trị viên quản lý ACL theo mã hồ sơ ngay cả khi chưa được cấp quyền đọc nội dung.
- Dữ liệu tệp nằm trong PostgreSQL; danh sách, tìm kiếm, trang chi tiết, mọi phiên bản và đường dẫn tải đều dùng cùng điều kiện quyền xem. Phiên bản mới được ghi thêm, giữ nguyên phiên bản cũ. Thùng rác không có thao tác xóa vĩnh viễn.
- Tìm kiếm theo tiêu đề hoặc tên tệp. Hỗ trợ xem PDF trong trình duyệt và tải xuống tệp gốc; nội dung tệp Office không được chỉnh sửa trên web.

## Cài trên VM 172.16.120.6

Cài [Docker Engine và Compose plugin cho Ubuntu](https://docs.docker.com/engine/install/ubuntu/). Image Docker đã có Node.js 24, nên cách cài này không phụ thuộc phiên bản Node cài ngoài VM.

### 1. Chuẩn bị mã và ổ dữ liệu

Từ thư mục gốc của repo, kiểm tra ổ dữ liệu đã mount đúng chỗ bằng `findmnt` trước khi tạo thư mục PostgreSQL. Ví dụ với đường dẫn mặc định:

```bash
sudo mkdir -p /srv/document-online/postgres
test -e .env || install -m 0600 .env.example .env
nano .env
```

Đặt `POSTGRES_PASSWORD` và `APP_DB_PASSWORD` thành hai giá trị ngẫu nhiên khác nhau. Có thể chạy `openssl rand -hex 32` hai lần để sinh chúng.

```dotenv
APP_BIND_IP=172.16.120.6
APP_PORT=3100
PUBLIC_URL=https://tailieu.congty.vn
POSTGRES_DATA_DIR=/srv/document-online/postgres
POSTGRES_PASSWORD=THAY_BANG_CHUOI_NGAU_NHIEN_1
APP_DB_PASSWORD=THAY_BANG_CHUOI_NGAU_NHIEN_2
```

`PUBLIC_URL` phải đúng địa chỉ nhân viên sẽ mở, bao gồm giao thức và cổng nếu khác mặc định. Nếu đang dùng ổ riêng ở vị trí khác, đặt `POSTGRES_DATA_DIR` tới thư mục con trên ổ đó. PostgreSQL dùng cổng nội bộ Compose. Phần web dùng tài khoản DB riêng, không có quyền xóa phiên bản hoặc nhật ký.

### 2. Khởi động và tạo admin

```bash
docker compose build migrate
docker compose up -d
docker compose ps -a
docker compose logs migrate
curl -fsS http://172.16.120.6:3100/healthz
```

Tạo admin một lần sau khi migration thành công.

```bash
read -rsp 'Mật khẩu admin (12–128 ký tự): ' admin_password
printf '\n'
printf '%s' "$admin_password" | docker compose run --rm --no-deps -T migrate node scripts/create-admin.mjs
unset admin_password
```

### 3. Cấu hình Nginx Proxy Manager

Trong **Hosts → Proxy Hosts**, dùng tên miền ở `PUBLIC_URL`, **Scheme** `http`, **Forward Hostname / IP** `172.16.120.6`, **Forward Port** `3100`. Chọn chứng chỉ ở tab **SSL** rồi bật **Force SSL**. Đặt DNS trỏ về NPM và giới hạn cổng TCP `3100` trên ACL giữa các VLAN để chỉ nguồn NPM tới được. NPM cần ghi đè cấu hình giới hạn body để cho phép tệp 20 MB. Trong **Advanced**:

```nginx
client_max_body_size 21m;
```

Để thử bằng IP từ máy tính trước khi nối NPM, đặt tạm `PUBLIC_URL=http://172.16.120.6:3100`, áp dụng bằng `docker compose up -d app` và truy cập địa chỉ đó từ VLAN kiểm thử. Khi dùng tài liệu thật, đặt lại URL HTTPS rồi chạy lại lệnh trên.

### 4. Kiểm tra sau cài

1. Đăng nhập admin, tạo phòng ban, tạo một người tải lên và một nhân viên xem.
2. Tạo thư mục, tải PDF thử, tìm theo tên tệp. Thử trực tiếp URL tải bằng tài khoản chưa được cấp quyền.
3. Cấp quyền qua nhóm và kiểm tra tài khoản người xem. Gỡ quyền nhóm và kiểm tra lại URL cũ.
4. Tải phiên bản thứ hai, mở bản thứ nhất trong chi tiết. Đưa tài liệu vào thùng rác, sau đó khôi phục và kiểm tra nhật ký.

## Sao lưu và diễn tập khôi phục

Sao lưu định kỳ sang thiết bị hoặc thư mục lưu trữ khác ổ dữ liệu. Sao lưu gồm tệp, phiên bản, tài khoản, quyền và nhật ký. Lưu cấu hình `.env` riêng tại nơi chỉ quản trị viên được truy cập.

```bash
bash scripts/database-backup.sh backup /srv/backups/document-online
bash scripts/database-backup.sh verify /srv/backups/document-online/TEN_TEP.dump
```

Lệnh `verify` phục hồi vào **cơ sở dữ liệu kiểm tra riêng** và in số tài khoản, tài liệu, phiên bản, tờ trình, lượt gửi, trao đổi, tệp đính kèm và tổng byte để đối chiếu. Sau đó lệnh chạy lại bài kiểm thử quyền trước khi xóa database kiểm tra. Khi phục hồi vào môi trường thay thế, chạy `pg_restore` lên database trống, chạy provisioning quyền runtime, rồi xác nhận đăng nhập, quyền xem và phiên bản trước khi chuyển NPM.

## Kiểm thử kỹ thuật

```bash
# SQL ACL, có thể chạy trên database kiểm thử đã migration.
docker compose run --rm --no-deps -T migrate node --test scripts/permissions.test.mjs
```

Bài kiểm thử HTTP dùng database mới đã migration và một tài khoản admin kiểm thử. Chạy từ máy có Node.js 24 với `TEST_APP_URL` là URL kết nối, `PUBLIC_URL` là origin đã cấu hình và `TEST_ADMIN_PASSWORD` là mật khẩu admin kiểm thử. Chạy HTTP trước bài SQL nếu dùng chung database, vì sequence PostgreSQL tăng ngay cả khi rollback fixture.

```bash
node --test scripts/http.test.mjs
```

Để cập nhật, sao lưu và xác minh khôi phục trước, rồi thực hiện mục **Cập nhật bản đang chạy** bên dưới và kiểm tra lại `/healthz`.

## Đổi thương hiệu theo bản cài

Trong tệp `.env` của từng khách, đặt tên và URL HTTPS tới ảnh logo. Tên hiển thị ở trang đăng nhập, thanh điều hướng và tiêu đề tab. Để trống URL để dùng biểu tượng mặc định.

```dotenv
BRAND_NAME="Kho tài liệu Hội An Memories Land"
BRAND_LOGO_URL=https://example.com/logo.png
```

Sau khi đã cập nhật mã lần đầu, các lần đổi thương hiệu chỉ cần chạy `docker compose up -d --no-deps --force-recreate app`.

### Thương hiệu và nhân viên trong Admin

Mở **Thương hiệu** để đổi tên hiển thị hoặc tải logo PNG, JPEG, WebP tối đa 1 MB. Tên và ảnh do Admin lưu được ưu tiên trên trang đăng nhập.

Tạo danh mục tại **Quản trị chung → Chức vụ**, rồi chọn chức vụ khi tạo hoặc sửa tài khoản. Khi đổi tên trong danh mục, tên mới được cập nhật cho các tài khoản đang dùng chức vụ đó.

Ở màn hình đăng nhập, người dùng có thể nhập tên đăng nhập hoặc email được gán cho duy nhất một tài khoản. Tên đăng nhập và email của cùng tài khoản dùng chung giới hạn thử mật khẩu.

Trong **Nhân viên**, tải mẫu Excel, điền tối đa 100 dòng, tải lên rồi xem trước và xác nhận các dòng hợp lệ. Email và chức vụ có thể bỏ trống. Điền tên phòng ban đã tạo và chọn vai trò Nhân viên hoặc Người tải lên. Có thể điền tên chức vụ từ trang tính **Chức vụ** trong mẫu Excel. Mẫu cũ thiếu cột này vẫn dùng được. Mỗi tài khoản nhập hàng loạt có mật khẩu tạm riêng, hiển thị đúng một lần sau khi tạo. Người dùng phải đổi mật khẩu tạm trước khi truy cập tài liệu. File Excel kết quả không chứa mật khẩu.

### Hiện IP đăng nhập sau Nginx Proxy Manager

Giới hạn TCP 3100 bằng ACL giữa các VLAN hoặc quy tắc firewall áp dụng cho cổng Docker, để chỉ máy NPM truy cập backend. NPM ghi đè `X-Real-IP` bằng IP kết nối. Document Online kiểm tra thêm mã bí mật dùng chung trước khi ghi IP vào nhật ký.

1. Tạo mã bằng `openssl rand -hex 32`, rồi đặt trong `/opt/document-online/.env` dưới dạng `PROXY_IP_TOKEN=<mã vừa tạo>`. Đặt `TRUST_PROXY_HEADERS=1`. Giữ quyền đọc tệp cấu hình cho quản trị viên.
2. Trong Proxy Host của Document Online, mở **Custom Locations**, thêm đường dẫn `/api/action/login` với cùng upstream HTTP, IP `172.16.120.6`, cổng `3100`. Trong phần cấu hình của **location này**, thêm dòng bên dưới. Mẫu Custom Location của NPM tự ghi đè `X-Real-IP` và áp dụng Access List của host. Xem [mẫu cấu hình location của NPM](https://github.com/NginxProxyManager/nginx-proxy-manager/blob/develop/backend/templates/_location.conf).

   ```nginx
   proxy_set_header X-Document-Proxy-Token "THAY_BANG_MA_VUA_TAO";
   ```

3. Tạo lại container app và đăng nhập qua tên miền HTTPS. Trong **Quản trị → Nhật ký**, chọn **Kiểm tra IP** để xác nhận app nhận IP từ proxy, rồi xem dòng **Đăng nhập** mới. IP là địa chỉ NPM nhìn thấy, có thể là địa chỉ NAT hoặc VPN. Đăng nhập vẫn hoạt động khi mã bị thiếu hoặc sai, và cột IP sẽ để trống.

### Cập nhật bản đang chạy

Chạy trong thư mục dự án. Bước migration cần hoàn tất trước khi tạo lại app.

```bash
git pull --ff-only
docker compose build migrate &&
docker compose run --rm --no-deps -T migrate &&
docker compose up -d --no-deps --force-recreate app
```

### Thông báo và danh mục

Trên điện thoại, nút **Menu** ở góc trên bên phải mở cùng danh sách điều hướng như trên máy tính. Thanh dưới cùng mở **Thư viện**, **Thông báo** và **Tài khoản**. Trong **Thông báo**, quản trị viên chọn nhân viên nhận tin. Số chưa đọc trên điện thoại cập nhật khi mở trang và tối đa khoảng 30 giây khi trang đang mở. Mỗi người nhận có trạng thái đọc riêng.

Quản trị viên có thể xóa thư mục, phòng ban và nhóm quyền sau khi gỡ liên kết. Dời tài liệu trong **Phân quyền** hoặc **Thùng rác**, gỡ quyền ở trang thư mục, chuyển nhân viên trong **Nhân viên** và gỡ thành viên cũng như quyền được cấp cho nhóm trước khi xóa nhóm.

### Cây thư mục

Trong **Thư mục**, quản trị viên có thể tạo thư mục cấp ngoài như **Quyết định**. Người có quyền tải lên có thể tạo thư mục con trong các thư mục được cấp quyền sử dụng. Thư mục con mới mặc định kế thừa quyền xem từ thư mục cha. Khi quyền ở cha thay đổi, các nhánh đang kế thừa nhận thay đổi ngay. Quản trị viên có thể bật, tắt kế thừa và cấp quyền bổ sung cho từng thư mục. Thư mục có sẵn giữ thiết lập quyền hiện tại sau khi cập nhật.

### Hồ sơ, ảnh đại diện và khôi phục mật khẩu

Người dùng mở **Tài khoản** để đổi ảnh đại diện và mật khẩu. Tên hiển thị chỉ tự sửa được khi admin bật **Cho phép tự đổi tên hiển thị** cho tài khoản đó trong **Nhân viên**. Email khôi phục do admin quản lý. Nếu xóa một tài khoản nhân viên, hệ thống kết thúc phiên đăng nhập và thu hồi quyền của tài khoản đó. Tài liệu đã đăng, tên đăng nhập lịch sử và nhật ký được giữ. Tài khoản quản trị viên được bảo vệ khỏi thao tác xóa.

Để bật khôi phục qua email, cấu hình `PUBLIC_URL` HTTPS và tạo một lần khóa 32 byte trong `.env`. Giữ khóa này khi sao lưu hoặc chuyển VM. Nếu thay khóa, cần nhập lại mật khẩu SMTP.

```bash
cd /opt/document-online
if ! grep -Eq '^SMTP_ENCRYPTION_KEY=[0-9a-fA-F]{64}$' .env; then
  key=$(openssl rand -hex 32)
  sed -i '/^[[:space:]]*SMTP_ENCRYPTION_KEY=/d' .env
  printf '\nSMTP_ENCRYPTION_KEY=%s\n' "$key" >> .env
  unset key
fi
```

Sau khi cập nhật và chạy migration, vào **Quản trị → Email SMTP** để nhập máy chủ, cổng 465 TLS hoặc 587 STARTTLS, địa chỉ gửi, tài khoản và mật khẩu SMTP. Dùng **Kiểm tra kết nối**, rồi thử **Quên mật khẩu** với một email thử nghiệm. Liên kết hết hạn sau 20 phút và dùng một lần.

### Phòng ban nhiều cấp và chọn thành viên

Mở **Quản trị → Phòng ban** để tạo cây cơ cấu tổ chức hoặc đổi cấp trên của phòng ban hiện có. Tài khoản nhân viên giữ nguyên phòng ban đã gán khi phòng ban được chuyển nhánh. File Excel có thể dùng đường dẫn đầy đủ như `Khối / Khách sạn / Lễ tân`.

Trong **Quản trị → Nhóm quyền**, bộ lọc phòng ban bao gồm các cấp dưới của mục đã chọn. Bạn có thể kết hợp tên, phòng ban và vai trò, rồi bấm **Chọn tất cả theo bộ lọc**. Chuyển bộ lọc vẫn giữ những lựa chọn trước đó. Bấm **Lưu thành viên** để áp dụng.

### Cấp quyền cho phòng ban hoặc toàn công ty

Trong **Thư mục** hoặc **Phân quyền**, đánh dấu một hoặc nhiều **Phòng ban** hoặc bật **Tất cả nhân viên đang hoạt động**. Người được cấp phải đăng nhập. Quyền phòng ban lấy theo phòng ban hiện tại của tài khoản. Cấp cho phòng ban cha sẽ áp dụng cho phòng ban đó và mọi cấp dưới, kể cả quyền đã cấp trước khi cập nhật. Quyền cho thư mục áp dụng cho tài liệu nằm trực tiếp trong thư mục đó. Có thể cấp thêm quyền qua nhóm hoặc cá nhân. Thu hồi một nguồn quyền không thu hồi các quyền còn được cấp từ nguồn khác.

### Thông báo tài liệu mới

Khi tải tài liệu, **Thông báo cho người có quyền xem** được chọn sẵn. Thông báo trong ứng dụng mang tên người tải lên, kèm liên kết đến tài liệu. Người nhận phải có quyền đang hiệu lực để thấy thông báo. Nếu quyền được cấp sau, thông báo được tạo khi lưu quyền hoặc cập nhật thành viên liên quan, tối đa một lần cho mỗi người và tài liệu. Tài liệu cũ giữ nguyên trạng thái khi cập nhật.
