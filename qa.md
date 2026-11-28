# 1. Khi nào nên Fail, khi nào nên Recover?

## Nên fail fast khi:

- **Lỗi lập trình:** vi phạm invariant, tham số sai kiểu, `undefined` ở chỗ không được phép. Ví dụ `newStatus` là `undefined` trong demo. Không có cách "chữa" hợp lý, vì tiếp tục chỉ làm hỏng dữ liệu.
- **Không biết chắc trạng thái hệ thống.** Ví dụ một thao tác ghi dở dang. Tiếp tục thì khả năng cao ghi sai thêm.
- **Không có hành động đúng nào để làm tiếp.** Thiếu config bắt buộc, thiếu quyền, lỗi 4xx do request sai (như 404 trong demo: retry vô nghĩa).
- **Giá trị mặc định có thể che bug.** Nếu thay lỗi bằng `0`, `''` hay `[]` và không ai biết, đó là thất bại im lặng.

## Nên recover khi:

- **Lỗi tạm thời và đã biết cách xử lý:** timeout, 429, 503, mất kết nối thoáng qua. Retry có giới hạn (backoff, số lần tối đa) là hợp lý.
- **Có phương án thay thế rõ ràng:** cache cũ, tính năng phụ không quan trọng (ví dụ ảnh đại diện không tải được thì hiện ảnh mặc định).
- **Lỗi do người dùng nhập:** không nên crash, mà báo lỗi rõ ràng để họ sửa.
- **Cô lập lỗi theo đơn vị:** xử lý hàng loạt thì một item hỏng không nên làm hỏng cả batch. Ghi nhận lỗi, đi tiếp, rồi báo tổng hợp.
- **Cần dọn dẹp trước khi thoát:** rollback, giải phóng tài nguyên, đóng kết nối.

## Điều quan trọng nhất: "Recover" không có nghĩa là "nuốt lỗi". Recover đúng nghĩa luôn có ba điều:

1. **Biết loại lỗi cụ thể** (không `catch` chung chung rồi bỏ qua).
2. **Có hành động thay thế rõ ràng** (retry, fallback, báo người dùng).
3. **Vẫn ghi log** để lỗi không biến mất.

Ở demo của bạn, `main` chính là điểm recover: nó bắt lỗi, in ra rồi dừng. Các tầng dưới thì không recover mà chỉ thêm ngữ cảnh rồi đẩy lỗi lên. Đây là mô hình tốt: **tầng dưới không đủ ngữ cảnh để quyết định, nên trả lỗi lên. Tầng biết đủ ngữ cảnh mới quyết định fail hay recover.**

## Tóm lại:

> "Mặc định là fail to và rõ. Recover chỉ khi bạn biết lỗi gì, biết làm gì tiếp, và vẫn để lại dấu vết."

---

# 2. Đâu là ranh giới giữa dữ liệu cần validate kĩ và dữ liệu có thể tin tưởng, để tránh validate lặp đi lặp lại gây rối code?

Ranh giới nằm ở **nguồn gốc dữ liệu**, không nằm ở loại dữ liệu. Câu hỏi cần đặt ra là: "Dữ liệu này đi qua một ranh giới tin cậy chưa, và ai đã chứng minh nó hợp lệ?"

## Nguyên tắc cốt lõi

**Validate một lần ở ranh giới, sau đó biến dữ liệu thành kiểu "đã được chứng minh", và bên trong thì tin vào kiểu đó.**

### Phải validate kỹ (ranh giới hệ thống)

- Input từ người dùng: form, query string, body request, file upload.
- Dữ liệu từ hệ thống ngoài: API bên thứ ba, message queue, webhook.
- Dữ liệu đọc từ DB, file, cache mà bạn không kiểm soát hoàn toàn (dữ liệu cũ, schema đã đổi, ai đó sửa tay).
- Biến môi trường và file config.
- Kết quả trả về của SDK/thư viện mà hợp đồng của nó không đảm bảo (như `response.resource` trong demo có thể rỗng).

### Có thể tin tưởng (bên trong)

- Dữ liệu đã đi qua lớp validate của chính bạn và được chuyển thành kiểu rõ ràng (kiểu đã parse, object đã chuẩn hóa).
- Tham số giữa các hàm nội bộ private, cùng module, cùng team.
- Dữ liệu do chính code của bạn vừa tạo ra.
- Những gì type system đã đảm bảo (TypeScript, Rust...).

## Cách tránh validate lặp lại

1. **Parse, đừng chỉ validate.** Sau khi kiểm tra, trả về một giá trị mới có kiểu hoặc cấu trúc chắc chắn (ví dụ object `{itemId, status}` đã chuẩn hóa). Các tầng sau nhận giá trị đó, không kiểm tra lại. Đây là ý "parse, don't validate".
2. **Chỉ một cửa vào.** Mỗi luồng dữ liệu chỉ có một điểm validate (controller, handler, adapter), không rải khắp các tầng.
3. **Dùng schema tập trung** (zod, joi, JSON Schema) thay cho các `if` viết tay ở nhiều nơi.
4. **Dùng type system** để biểu diễn "đã hợp lệ" (ví dụ branded type, `NonEmptyString`).
5. **Dùng `assert` cho invariant nội bộ.** Nó rất rẻ, và nổ to nếu bug lập trình làm vỡ giả định. Chỉ cần một dòng, không cần xử lý cầu kỳ.

## Phép thử nhanh

Trước khi thêm một đoạn kiểm tra, tự hỏi:

- **Nếu điều kiện này sai, đó là lỗi của người gọi (bug) hay của thế giới ngoài?** Bug thì dùng `assert` hoặc để fail fast. Thế giới ngoài thì validate và báo lỗi tử tế.
- **Có tầng nào phía trên đã chứng minh điều này chưa?** Nếu có, không lặp lại.
- **Nếu kiểm tra này bị xóa, lỗi sẽ nổ ở đâu và khó đoán đến mức nào?** Nếu nổ ngay và rõ thì không cần check thêm.

## Áp dụng vào demo của bạn

`patchStatus` hiện validate `itemId` và `newStatus`. Điều này có thể gây tranh luận, vì cả hai đều là tham số nội bộ truyền từ `doBusiness`. Có hai cách nói thật, bạn nên chọn một:

- **`patchStatus` là ranh giới của một module** (sẽ được gọi từ nhiều nơi, hoặc là lớp truy cập DB). Khi đó validate ở đây là hợp lý, vì nó là cửa vào của lớp dữ liệu.
- **`getNewStatus` là ranh giới thật**, vì nó có thể trả `undefined` (đúng như dòng comment trong code). Khi đó kiểm tra nên nằm sát nguồn, và `patchStatus` chỉ cần `assert` nhẹ.

Kiểm tra `response.resource` thì rất đúng, vì đó là ranh giới với SDK bên ngoài.

Cũng nên chuẩn bị trả lời nếu có người hỏi: "Validate ở đây thừa mà?" Câu trả lời gọn: _"Đây là ranh giới của lớp truy cập dữ liệu, và demo cố ý để lộ cái giá của việc phòng thủ. Trong dự án thật, tôi sẽ dồn nó về một chỗ."_

## Quy tắc ngắn gọn để đưa vào talk

> "Ngoài biên thì nghi ngờ, trong biên thì tin. Kiểm tra một lần ở cửa, rồi đổi dữ liệu thành thứ không cần kiểm tra lại."

Đây cũng khớp với phần "Phòng thủ cũng có giới hạn" ở Phần 4 của `script.v2.md`. Nếu bạn muốn, tôi có thể mở rộng phần đó bằng một ví dụ code ngắn: một hàm `parseItemInput()` ở ranh giới và các hàm bên trong không cần kiểm tra nữa.

## Trong những codebase JS mà tôi làm, lắm lúc có những function đang private, hôm sau người ta biến nó thành public. Tôi không thể điều khiển được điều này, tôi thấy validate đi validate lại còn hơn bỏ sót?

Quan điểm của bạn hợp lý trong bối cảnh đó. Tôi nhượng bộ một phần, nhưng vẫn giữ một lo ngại.

## Bạn đúng ở đâu

Nguyên tắc "tin vào bên trong" dựa trên một giả định: **ranh giới ổn định và có ai đó (type system, review, quy ước) giữ nó**. Trong JS thuần, nơi:

- không có type để khóa hợp đồng,
- "private" chỉ là quy ước và có thể đổi sau một đêm,
- bạn không kiểm soát được codebase,

thì giả định đó không còn đúng. Khi đó, chi phí của một lần bỏ sót (bug nổ ở xa, dữ liệu ghi sai) thường lớn hơn chi phí của vài dòng `if` thừa. Với hàm có **tác dụng phụ không hoàn tác được** (ghi DB, gửi tiền, xóa dữ liệu) như `patchStatus` trong demo, tôi cũng sẽ chọn validate dư.

Nói cách khác, "validate một lần ở biên" là lý tưởng khi biên được bảo vệ. Khi biên không được bảo vệ, mỗi hàm tự trở thành biên của chính nó.

## Lo ngại của tôi

Validate lặp lại không miễn phí, và cái giá không nằm ở hiệu năng:

- **Che bug thay vì lộ bug:** nếu mỗi tầng tự "sửa" dữ liệu (ép kiểu, gán mặc định) thì lỗi vẫn biến mất âm thầm.
- **Thông điệp lỗi lệch nhau, logic validate lệch nhau** giữa các tầng. Sau vài tháng, hai nơi kiểm tra cùng một thứ nhưng quy tắc đã khác nhau, và không ai biết bên nào đúng.
- **Nhiễu làm mất khả năng đọc:** đây chính là điều bạn muốn tránh ở talk này (tuyến tính). Một hàm 80% là kiểm tra thì khó thấy nghiệp vụ.
- **Cảm giác an toàn giả:** kiểm tra `typeof x === 'string'` không chứng minh `x` là một id hợp lệ.

## Cách giữ sự an toàn mà không bị rối

Không phải chọn giữa "validate hết" và "tin hết". Bạn có thể **phân hạng theo mức rủi ro**:

| Loại hàm                                           | Mức phòng thủ                                   |
| -------------------------------------------------- | ----------------------------------------------- |
| Có tác dụng phụ không hoàn tác (ghi DB, tiền, xóa) | Validate đầy đủ, dù là hàm nội bộ               |
| Hàm đọc hoặc tính toán thuần                       | Chỉ cần `assert` nhẹ ở những tham số quan trọng |
| Hàm tiện ích nhỏ, hiển thị                         | Thường không cần                                |

Và một vài cách giảm chi phí khi đã quyết định validate dư:

1. **Gom logic kiểm tra vào hàm dùng chung** (`assertNonEmptyString(value, name)`), để bạn lặp _lời gọi_ chứ không lặp _logic_. Một dòng mỗi tham số, thông điệp lỗi thống nhất.
2. **Thêm JSDoc + `// @ts-check`** hoặc chuyển dần sang TypeScript. Đây là cách rẻ nhất để biến "quy ước" thành thứ trình biên dịch giữ giúp bạn, nhất là cho những hàm hay bị chuyển từ private sang public.
3. **Dùng schema (zod...)** ở hàm có tác dụng phụ, thay vì viết tay hàng loạt `if`.
4. **Giữ một nguyên tắc: validate để fail, không validate để sửa.** Gặp dữ liệu sai thì ném lỗi rõ ràng, không đoán ý.

## Áp dụng vào talk

Tình huống của bạn thực ra là một chi tiết thật thú vị để đưa vào phần "Phòng thủ cũng có giới hạn" ở Phần 4. Bạn có thể nói thẳng:

> "Lý thuyết nói validate một lần ở biên. Nhưng trong codebase JS mà biên có thể bị dịch chuyển bất cứ lúc nào, mình chọn phòng thủ dư ở những hàm có tác dụng phụ, và giữ cho chi phí đó thấp bằng các helper dùng chung."

Cách nói này trung thực và khó bị phản biện hơn một quy tắc cứng. Nó cũng giải thích luôn vì sao `patchStatus` trong demo vẫn tự kiểm tra tham số.
