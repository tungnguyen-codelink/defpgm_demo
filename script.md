# Luồng code tuyến tính và Lập trình phòng thủ (~40 phút)

# Phần 1: Thế giới không màu hồng (~6')

## Thông điệp mở đầu

- Chúng ta thường chăm chăm viết cho "Happy Path" (kịch bản mọi thứ suôn sẻ).
- Thực tế, hệ thống dành phần lớn thời gian đối mặt với "Sad Path": dữ liệu không mong muốn, mất mạng, sập server...

## Demo xuyên suốt (`defpgm_demo`): cập nhật status của một item trong CosmosDB

Luồng: `main` -> `doBusiness(itemId)` -> `getNewStatus()` + `patchStatus(itemId, newStatus)`. Xử lý 2 item, item thứ hai có id sai nên CosmosDB trả 404.

- `example_nondef.js` (không phòng thủ, ~44 dòng): chỉ viết cho Happy Path, một `try/catch` ngoài cùng.
- `example_def.js` (phòng thủ, ~141 dòng): validate input, bọc lỗi bằng `tryCatch`/`unwrap`, kiểm tra response, gắn `cause` ở mỗi tầng.

## Kịch bản trình bày

1. **Chạy `nondef`**, đặt ba câu hỏi và để khán giả tự thấy là không trả lời được:
   - Lỗi ở item nào? (stack dừng ở `doBusiness:19`, dòng dùng chung cho cả hai lần gọi, không có frame `main`)
   - Item 1 đã xử lý xong chưa?
   - Lỗi ở bước nào, với tham số nào?
2. **Chạy `def`**, đọc 3 dòng đầu của trace (nên cắt gọn phần diagnostics JSON dài bằng `...`):
   - `[main] Failed to process item=703...b90` -> biết item nào, và suy ra item 1 đã xong.
   - `[doBusiness] Failed to patch status` -> biết bước nào.
   - `[patchStatus] CosmosDB failed to patch item itemId=..., newStatus=...` -> biết tham số.
   - Dòng cuối là lỗi gốc 404 NotFound của SDK, vẫn còn nguyên nhờ `{cause}`.
3. **Bật dòng `return undefined` trong `getNewStatus`**, chạy lại cả hai:
   - `def`: chặn ngay tại `patchStatus` với thông báo `Value is required... received: undefined`, trước khi gọi mạng.
   - `nondef`: `undefined` đi thẳng vào request, lỗi nổ ở xa nguồn gốc (hoặc tệ hơn là ghi sai dữ liệu).
4. **Chốt bằng con số:** ~44 dòng so với ~141 dòng. Chi phí là có thật, Phần 4 sẽ bàn vì sao vẫn đáng, và Phần 3 sẽ cho thấy cách giữ cho đoạn code đó vẫn đọc gọn.

## Demo cho thấy những ưu điểm gì của lập trình phòng thủ

- **Không mất dấu vết:** ngữ cảnh nằm trong thông điệp (`[main]`, `[doBusiness]`, `[patchStatus]` như một "stack trace thủ công"), không phụ thuộc vào stack bất đồng bộ vốn hay bị cắt.
- **Chuỗi nguyên nhân (`cause chain`):** mỗi tầng thêm đúng thứ nó biết (item nào, bước nào, tham số nào), tầng cuối là lỗi gốc của SDK. Chỉ cần đọc 3 dòng đầu là kết luận được.
- **Không che giấu, không nuốt lỗi gốc:** minh họa trực tiếp cho nguyên tắc ở Phần 2.
- **Biết trạng thái hệ thống sau lỗi:** lỗi ở item 2 nghĩa là item 1 đã xong. Có thể kể cả dữ liệu xử lý dở dang.
- **Chặn dữ liệu sai trước khi tới DB:** lỗi bị bắt sát nơi gây ra, thay vì nổ ở xa (ví dụ `undefined` ở trên).
- **Chống thất bại im lặng:** kiểm tra `response.resource`, vì SDK có thể trả "thành công" nhưng không có dữ liệu. `nondef` sẽ trả `undefined` và caller coi như xong.
- **Luồng đọc tuyến tính:** `doBusiness` là chuỗi `tryCatch -> unwrap -> tryCatch -> unwrap`, không `try/catch` hay `if/else` lồng nhau (cầu nối sang Phần 3 và Phần 5).
- **Xử lý lỗi tập trung:** chỉ `main` quyết định in log và dừng, các tầng dưới chỉ trả lỗi lên.

## Nói thẳng về điểm chưa hoàn hảo (để khỏi bị hỏi vặn)

- `errstr` đã được cải tiến: ngoài `stack`/`message`, nó in thêm dòng `[meta]` (`code`, `activityId`...) cho từng lỗi trong chuỗi `cause`, nên có sẵn `code=404` và `activityId` để mở ticket với Azure. Cố ý không in `headers`/`diagnostics` để tránh nhiễu. Cái giá: thêm ~16 dòng code.
- Trace của `def` có dòng JSON diagnostics rất dài và frame `tryCatch` lặp lại, nên cắt gọn khi trình chiếu.
- `main` lặp lại hai khối `if (rs.error)` giống nhau, vẫn còn gom gọn được (xem cuối mục demo ở Phần 3).

# Phần 2: Đón đầu thất bại (~7')

## Ba nguyên tắc cốt lõi

1. **Lỗi là kết quả hợp lệ, không phải điều bất ngờ.** Hàm có thể thất bại thì chữ ký/giá trị trả về phải phản ánh điều đó, và caller phải xử lý nó như mọi kết quả khác.
2. **Kiểm tra lỗi trước, chạm dữ liệu sau.** Không thể chạm vào `user.email` nếu chưa chứng minh được việc lấy `user` thành công.
3. **Fail fast, fail early.** Gặp lỗi thì xử lý và thoát hàm ngay, không đi tiếp trong trạng thái không ổn định. Báo lỗi to và rõ, không che giấu, không nuốt.

## Phân biệt hai loại lỗi (tránh hiểu nhầm "fail fast = cho crash")

Tiêu chí phân loại: **lỗi này do ai sai?** Phép thử nhanh: _"Nếu code của mình hoàn toàn đúng, lỗi này còn xảy ra không?"_ Hết xảy ra thì là lỗi lập trình, còn xảy ra thì là lỗi môi trường.

|                       | Lỗi lập trình                                                                  | Lỗi môi trường                                                         |
| --------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| Ai sai?               | **Code của ta** (hoặc code gọi ta) vi phạm hợp đồng                            | **Thế giới bên ngoài** không như mong đợi, dù code ta đúng             |
| Kỳ vọng nếu code đúng | Không nên xảy ra. Nếu xảy ra tức là có bug, đó là một tín hiệu chẩn đoán       | Vẫn xảy ra bình thường. Hệ thống đủ lớn, chạy đủ lâu thì chắc chắn gặp |
| Ví dụ                 | Truyền `undefined` vào chỗ bắt buộc có giá trị, truy cập thuộc tính của `null` | Mất mạng, timeout, server 503, user nhập sai email, file không tồn tại |
| Báo cho ai            | Lập trình viên (log, alert, crash report)                                      | Người dùng (thông báo dễ hiểu) **và** người vận hành (log, metric)     |
| Làm gì sau khi báo    | Dừng phạm vi hiện tại (request, job), không cố tiếp tục. Sửa code              | Tùy tình huống: retry có giới hạn, fallback, hoặc báo user thử lại     |
| Vì sao                | Trạng thái đã sai, tiếp tục chỉ làm hỏng thêm                                  | Trạng thái vẫn ổn, chỉ là việc chưa thành công                         |
| Điều không được làm   | Nuốt lỗi, hoặc đoán ý để "chữa"                                                | Nuốt lỗi, retry vô hạn, hoặc báo user bằng stack trace                 |

### Điểm chung: cả hai đều không được im lặng

Cả hai loại đều **không được mất dấu vết**. Khác biệt nằm ở _báo cho ai_ và _làm gì tiếp_, không phải ở chuyện có báo hay không. Lỗi môi trường mà "degrade nhẹ nhàng" nhưng không log thì vẫn là nuốt lỗi.

### Lưu ý khi phân loại

- Phân loại là một **phép thử tư duy**, không phải nhãn dán cố định. Cùng một lỗi có thể đổi loại tùy tầng đang xử lý.
  - Ví dụ: `patchStatus` nhận `itemId = undefined`. Với `patchStatus` đó là lỗi lập trình của caller. Nhưng nếu `itemId` đến từ request của user thì lỗi thật nằm ở tầng validate input phía trên (lỗi môi trường), và tầng đó nên báo user "thiếu id" chứ không để nó trượt xuống thành lỗi lập trình.
- Cách nói "không bao giờ xảy ra" là quá lời. Nói chính xác: "không nên xảy ra **nếu code đúng**".

## Gắn với demo

- `newStatus` là `undefined`: **lỗi lập trình** rõ ràng. `getNewStatus` vi phạm hợp đồng, fail fast ngay tại `patchStatus`, trước khi chạm mạng.
- 404 NotFound: **ca xám**. Ở tầng SDK đó là lỗi môi trường ("item không có trong DB"), nhưng nguyên nhân có thể là:
  - dữ liệu đầu vào xấu (user gửi id sai): lỗi môi trường, nên báo rõ "không tìm thấy";
  - hoặc code ta tạo ra id sai: lỗi lập trình.
  - Trong demo, `itemId2` là id gõ sai cố ý nên coi là dữ liệu đầu vào xấu. **Nói rõ giả định này với khán giả.**
- Cả hai trường hợp đều được báo rõ bằng cause chain. Khác nhau ở việc sau đó `main` có thể làm gì (với 404: báo user, bỏ qua item, hoặc dừng; với `undefined`: dừng và sửa code).

## Lưu ý thuật ngữ

"Trả lỗi về cho caller" (error as value) và "dừng ngay khi gặp trạng thái sai" là hai việc khác nhau. Talk này ủng hộ cả hai, và dùng thuật ngữ nhất quán: **trả lỗi** và **thoát sớm**.

# Phần 3: Luồng code tuyến tính (~12')

## Khái niệm

- Tuyến tính và phòng thủ là hai khái niệm tách biệt. Có thể có cái này mà không có cái kia, nhưng đi cùng nhau thì rất mạnh:
  - Tuyến tính: dễ đọc, dễ hiểu, dễ bảo trì.
  - Phòng thủ: ổn định, đáng tin cậy, bền bỉ.
- Tuyến tính là một thước đo mức độ, không phải Yes/No. Càng nhiều nhánh chồng chéo, vòng lặp/callback lồng nhau thì càng kém tuyến tính, càng phải cuộn lên xuống và nhảy qua lại.

## Demo: cùng phòng thủ, khác mức tuyến tính (`example_def_nonlinear.js` so với `example_def.js`)

Hai file có cùng business logic, cùng thông điệp lỗi, cùng các lớp phòng thủ (validate input, kiểm tra response, gắn `cause`). Chỉ khác cấu trúc code. Mục đích: cho thấy code phòng thủ **có thể không tuyến tính**, và khi đó khó đọc hơn nhiều.

|                         | `example_def_nonlinear.js`   | `example_def.js`                 |
| ----------------------- | ---------------------------- | -------------------------------- |
| Xử lý lỗi               | `if/else` lồng nhau          | `tryCatch` + `unwrap`, thoát sớm |
| Bất đồng bộ             | callback + `.then(ok, fail)` | `async/await`                    |
| Độ sâu lồng nhau tối đa | ~6 tầng (`patchStatus`)      | ~1 tầng                          |
| Số dòng                 | 147                          | 141                              |

### Kịch bản trình bày

1. Mở `patchStatus` của bản nonlinear và hỏi khán giả: "Nếu `itemId` sai thì chuyện gì xảy ra?" Để họ tự tìm câu trả lời: nhánh `else` báo lỗi nằm ở **cuối hàm**, cách điều kiện của nó hơn 80 dòng.
2. Chỉ ra happy path bị chôn sâu và thụt vào nhiều tầng, còn các nhánh lỗi nằm rải rác phía sau (thứ tự bị đảo).
3. Chỉ `main`: callback lồng 2 tầng cho đúng 2 item. Với 5 item thì thành callback hell.
4. Mở `patchStatus` của bản `example_def.js` để đối chiếu: đọc từ trên xuống, mỗi guard đứng cạnh thông báo lỗi của nó, happy path nằm sát lề trái.
5. Chốt: số dòng gần bằng nhau (147 so với 141), cùng mức phòng thủ. Khác biệt nằm ở **độ khó đọc**, không phải độ dài. Điều này cho thấy tuyến tính và phòng thủ là hai khái niệm độc lập.

### Điểm phụ có thể nói thêm

- Callback làm mất các frame `async` nên stack trace của bản nonlinear kém hữu ích hơn. (Cần chạy thật để lấy trace đối chiếu trước khi nói điều này.)

### Điểm còn cải tiến được ở bản tuyến tính

`main` của `example_def.js` vẫn lặp hai khối `if (rs.error) { console.error(...); return; }`. Có thể nhắc ngắn rằng tuyến tính là thước đo mức độ, bản này tốt nhưng vẫn gom được (ví dụ qua một hàm `runItem(itemId)`).

## Thủ pháp giữ code tuyến tính

- Guard Clause / Early Return để giảm nhánh lồng nhau.
- Hàm nhỏ, mỗi hàm một việc, tách hàm khi cần.
- Hạn chế độ sâu lồng nhau (ưu tiên tối đa 2 tầng) và giữ mỗi nhánh ngắn.
- JS: dùng async/await thay cho callback (demo ngắn callback lồng nhau so với async/await).

# Phần 4: Đánh đổi (~6')

## Nhược điểm

- Phải viết nhiều code hơn, nhiều đoạn xử lý lỗi lặp lại, dễ thấy tẻ nhạt. Con số thật từ demo: ~44 dòng so với ~141 dòng (hơn 3 lần).
- Đổi lại, ở demo ta biết chính xác item nào, bước nào, tham số nào mà không phải đoán.

## Vì sao vẫn đáng

- Code viết một lần, đọc vô số lần. Vài phút viết thêm hôm nay tiết kiệm hàng giờ debug ngày mai.
- Phát hiện lỗi càng sớm thì sửa càng rẻ. Bỏ qua lỗi thì hành vi khó đoán, khó debug, và khi đã lan rộng thì cái giá rất đắt.
- Báo lỗi sớm không làm hệ thống kém ổn định. Ngược lại, nhờ vậy lỗi được sửa nhiều hơn và hệ thống ổn định hơn.

## Phòng thủ cũng có giới hạn

- Phòng thủ ở **ranh giới** hệ thống (input ngoài, I/O, API bên thứ ba). Bên trong, tin vào type và invariant.
- Tránh: check lặp ở mọi tầng, `catch` rỗng, nuốt lỗi bằng giá trị mặc định (che mất bug thay vì xử lý).

# Phần 5: Cách tiếp cận ở các ngôn ngữ khác (~3')

- **C**: không có try/catch, hàm trả về mã lỗi hoặc giá trị đặc biệt, caller phải kiểm tra trước khi dùng dữ liệu.
- **Go**: `if err != nil` ngay sau mỗi lời gọi. Đây chính là guard clause.
- **Rust**: `Result<T, E>`, caller bắt buộc xử lý `Ok`/`Err` tách biệt, nếu không code sẽ không compile.
- Điểm chung: lỗi là một phần của giá trị trả về và buộc phải xử lý.

# Phần 6: Áp dụng ngay và kết luận (~6')

## Bốn việc làm được từ ngày mai

1. Validate input ở ranh giới hệ thống.
2. Kiểm tra kết quả trả về trước khi dùng dữ liệu.
3. Viết Guard Clause ở đầu hàm.
4. Không để `catch` rỗng.

## Liên hệ đời sống

- Không ai mua vé máy bay, ra sân bay, làm hết thủ tục check-in để rồi mới phát hiện hộ chiếu hết hạn. Kiểm tra sớm là lẽ thường.
- Hiểu lầm nhỏ với bạn bè, người yêu: nói ra khi còn nhỏ thì dễ xử lý, để dồn nén thì sẽ bùng nổ.

## Ba ý chốt

1. Lỗi là kết quả hợp lệ.
2. Kiểm tra trước, chạm dữ liệu sau.
3. Thoát sớm, đi thẳng.

## Câu cuối

Lập trình phòng thủ là một thay đổi về tư duy, không chỉ là cách viết code. Trong code cũng như trong đời, sự bình yên không đến từ việc vờ như điều xấu sẽ không xảy ra, mà đến từ việc đã lường trước, đã xử lý, và đã dọn đường cho happy path.

## Q&A

Xem [qa.md](qa.md).
