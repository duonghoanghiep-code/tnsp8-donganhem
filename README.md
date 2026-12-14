# TNSP8 · Đông Anh Em

Website ôn luyện phần thi **Kiến thức về giáo dục** (Vòng Chung kết, Cuộc thi Tài năng Sư phạm lần thứ tám – ULIS, ĐHQGHN).

- **Luyện tập**: lặp lại ngắt quãng (biến thể SM-2), thống kê đã ôn / tỉ lệ đúng / đến hạn; mỗi câu là một vòng tròn đậm dần theo mức ghi nhớ.
- **Thi thử**: đề 10 câu theo format thể lệ – 6 câu đa lựa chọn + 4 câu trả lời ngắn ≤ 3 từ (40 giây/câu), bấm giờ thật.
- **Ngân hàng**: tra cứu toàn bộ câu hỏi, đáp án, giải thích, nguồn.

Tỉ lệ bốc đề: 50% chủ đề năm nay · 20% phương pháp dạy học tích cực · 30% luật, chính sách và thời sự.

## Cấu trúc

```
index.html
assets/
  app.js        router + trang chủ, luyện tập, thi thử, ngân hàng
  bank.js       nạp câu hỏi, chấm trả lời ngắn, bốc đề theo tỉ lệ
  srs.js        lặp lại ngắt quãng, lưu localStorage
  data/q-*.js   ngân hàng câu hỏi
```

Trang tĩnh, không cần build: Vercel chỉ phục vụ file tĩnh.

## Thêm câu hỏi

Mỗi câu là một dòng trong `assets/data/q-*.js`:

```js
// đa lựa chọn: a = chỉ số đáp án đúng trong o (0–3); phương án được trộn ngẫu nhiên khi hiển thị
{id:"T999",c:"T",t:"m",q:"Câu hỏi?",o:["…","…","…","…"],a:2,e:"Giải thích",s:"Nguồn"},
// trả lời ngắn: a = danh sách đáp án chấp nhận (đáp án đầu là đáp án hiển thị)
{id:"L999",c:"L",t:"s",q:"Câu hỏi?",a:["Đáp án","cách viết khác"],e:"Giải thích",s:"Nguồn"},
```

`c`: `T` chủ đề · `M` phương pháp · `L` luật & thời sự. Đáp án hiển thị của câu trả lời ngắn không quá 3 tiếng; phần cố định đưa vào câu hỏi (VD: “…là tư duy gì?” → “Phát triển”). Trả lời ngắn được chấm sau khi bỏ dấu, viết thường, cho phép sai 1 ký tự với đáp án dài (không áp dụng cho số, ngày tháng).

Không viết "Phương án A/B…" trong phần giải thích vì phương án bị trộn.

## Chạy thử tại máy

```
python3 -m http.server 8000
# mở http://localhost:8000/
```
