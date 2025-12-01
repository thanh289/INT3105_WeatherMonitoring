# Weather Monitoring System

Dự án gốc: https://github.com/Deadrohan19/weather-monitoring

---

## Tổng Quan

Hệ thống giám sát thời tiết là một giải pháp toàn diện và bền vững, cung cấp:

- **Dữ liệu thời tiết thời gian thực** từ OpenWeatherMap API với WeatherAPI.com làm fallback
- **Cache thông minh** với Redis giúp tăng tốc **50-100 lần**
- **Xác thực người dùng** với JWT và kiểm soát truy cập dựa trên vai trò
- **Tóm tắt hàng ngày** với tính toán tự động mỗi 15 phút
- **Cảnh báo thông minh** qua email khi nhiệt độ vượt ngưỡng
- **Kiến trúc bền vững** với **Circuit Breaker** và **Retry Pattern**

**Lớp học phần**: Kiến trúc phần mềm - INT3105 2

**Giảng viên hướng dẫn**: Ths. Trần Mạnh Cường

**Thành viên nhóm 14:**

1. Trần Duy Thành - 23021720
2. Dương Anh Tuấn - 23021704
3. Nguyễn Lê Anh Tuấn - 23021708
4. Nguyễn Tuấn Nghĩa - 23021648

---

## Tính Năng

### Tính Năng Cơ Bản

* **Giám Sát Đa Thành Phố** - Theo dõi thời tiết thành phố
* **Dữ Liệu Thời Gian Thực** - Điều kiện thời tiết cập nhật mỗi 15 phút
* **Phân Tích Lịch Sử** - Lịch sử thời tiết với trực quan hóa xu hướng
* **Cảnh Báo Thông Minh** - Thông báo email cho ngưỡng nhiệt độ tùy chỉnh

### Tính Năng Nâng Cao (So với hệ thống gốc)

* **Redis Cache-Aside Pattern** - Tăng tốc nhiều lần với cache thông minh
* **Fallback API Pattern** - Tự động chuyển sang WeatherAPI.com khi OpenWeatherMap lỗi
* **Circuit Breaker (Opossum)** - Giảm thiểu ảnh hưởng khi API bên ngoài lỗi
* **Retry Logic (Axios-retry)** - Tự động thử lại (3 lần) cho lỗi tạm thời (lỗi mạng, server unavailable,...)
* **Rate Limiting** - Bảo vệ chống lạm dụng API
* **Response Compression** - Giảm băng thông với nén gzip
* **Health Monitoring** - Endpoint `/api/health` để kiểm tra trạng thái
* **Parallel Cron Processing** - Cập nhật thành phố song song thay vì tuần tự
* **Connection Pool Optimization** - Tăng số cổng kết nối tới database
* **Quản Lý Thành Phố** - Có thể thêm bớt các city bên sidebar thay vì hardcode
* **Quản Lý Người Dùng** - Xác thực bảo mật với danh sách thành phố cá nhân
* **Atomic Operations** - Sử dụng MongoDB aggregation pipeline để tránh race conditions khi tính toán daily summaries

---

## Công Nghệ Sử Dụng

### Backend

* **Runtime**: Node.js v14+
* **Framework**: Express.js
* **Database**: MongoDB v4+ (Mongoose ODM)
* **Cache**: Redis (ioredis client)
* **Authentication**: JWT + bcryptjs
* **Email**: Nodemailer
* **Resilience**: Opossum (Circuit Breaker), Axios-retry
* **Scheduling**: node-cron

### Frontend

* **Framework**: React 18+
* **Build Tool**: Vite
* **UI Components**: Custom components với Tailwind CSS
* **Charts**: Chart.js + react-chartjs-2
* **HTTP Client**: Axios
* **State Management**: React Hooks

### DevOps

* **Containerization**: Hỗ trợ Docker
* **Monitoring**: Health check endpoints
* **Performance**: Redis metrics, Cache hit rate tracking
* **Kiểm Thử Hiệu Năng**: **k6** (Performance & Load Testing)

---

## Phân Tích Cải Tiến Hiệu Năng

Kiểm thử được thực hiện bằng **k6** (Smoke Test: 5 VUs trong 30s) cho thấy sự cải thiện đột phá sau khi áp dụng các tính năng nâng cao (Cache, Resilience).

| Chỉ số | Trước Cải tiến | Sau Cải tiến | Hiệu quả |
| :--- | :--- | :--- | :--- |
| **Trạng thái** | Lỗi (FAILED) | Thành công (SUCCESS) | Khắc phục hoàn toàn lỗi |
| **Yêu cầu Thất bại** | **60 / 120 (50%)** | **0 / 120 (0%)** | **Giảm 100%** lỗi |
| **Avg Response Time** | **68.15 ms** | **3.40 ms** | **Giảm ~20 lần** độ trễ |
| **p95 Response Time** | **380.59 ms** | **6.39 ms** | **Giảm ~60 lần** độ trễ |

---

## Yêu Cầu Hệ Thống

Trước khi bắt đầu, đảm bảo bạn đã cài đặt:

- Node.js
- npm
- MongoDB
- Redis
- OpenWeatherMap API Key

---

## Cài Đặt

### 1. Clone Repository

```bash
git clone [https://github.com/thanh289/INT3105_WeatherMonitoring.git](https://github.com/thanh289/INT3105_WeatherMonitoring.git)
cd INT3105_WeatherMonitoring
