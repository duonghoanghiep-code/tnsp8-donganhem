# TNSP8 · Đông Anh Em

Website ôn luyện phần thi **Kiến thức về giáo dục** (Vòng Chung kết, Cuộc thi Tài năng Sư phạm lần thứ tám – ULIS, ĐHQGHN).

- **Thi đấu**: một máy làm MC, người chơi vào phòng bằng mã/QR. Chặng 1: 6 câu đa lựa chọn (A·B·C·D, đếm giờ 10–30 giây). Chặng 2: 4 câu trả lời ngắn ≤ 3 từ (30 giây suy nghĩ + 10 giây viết). Bảng xếp hạng sau mỗi câu, tải kết quả CSV.
- **Luyện tập**: lặp lại ngắt quãng (biến thể SM-2), thống kê đã ôn / tỉ lệ đúng / đến hạn; mỗi câu là một vòng tròn đậm dần theo mức ghi nhớ.
- **Thi thử**: đề 10 câu một người, bấm giờ thật.
- **Ngân hàng**: tra cứu toàn bộ câu hỏi, đáp án, giải thích, nguồn.

Tỉ lệ bốc đề theo thông tin nội bộ: 50% chủ đề năm nay · 20% phương pháp dạy học tích cực · 30% luật, chính sách và thời sự.

## Cấu trúc

```
index.html
assets/
  app.js        router + trang chủ, luyện tập, thi thử, ngân hàng
  arena.js      thi đấu nhiều người (MC giữ trạng thái trận)
  net.js        kết nối phòng: MQTT công cộng (EMQX/HiveMQ) + WebRTC P2P (PeerJS) + BroadcastChannel
  bank.js       nạp câu hỏi, chấm trả lời ngắn, bốc đề theo tỉ lệ
  srs.js        lặp lại ngắt quãng, lưu localStorage
  data/q-*.js   ngân hàng câu hỏi
```

Trang tĩnh, không cần build, không cần máy chủ riêng: Vercel chỉ phục vụ file tĩnh.

## Thêm câu hỏi

Mỗi câu là một dòng trong `assets/data/q-*.js`:

```js
// đa lựa chọn: a = chỉ số đáp án đúng trong o (0–3); phương án được trộn ngẫu nhiên khi hiển thị
{id:"T999",c:"T",t:"m",q:"Câu hỏi?",o:["…","…","…","…"],a:2,e:"Giải thích",s:"Nguồn"},
// trả lời ngắn: a = danh sách đáp án chấp nhận (đáp án đầu là đáp án hiển thị)
{id:"L999",c:"L",t:"s",q:"Câu hỏi?",a:["Đáp án","cách viết khác"],e:"Giải thích",s:"Nguồn"},
```

`c`: `T` chủ đề · `M` phương pháp · `L` luật & thời sự. `b:1` đánh dấu câu mẫu do BTC chia sẻ. Trả lời ngắn được chấm sau khi bỏ dấu, viết thường, cho phép sai 1 ký tự với đáp án dài (không áp dụng cho số, ngày tháng).

Không viết "Phương án A/B…" trong phần giải thích vì phương án bị trộn.

## Chạy thử tại máy

```
python3 -m http.server 8000
# mở http://localhost:8000/?net=local#/thi-dau  (chỉ dùng kênh nhiều tab trên cùng trình duyệt)
```
