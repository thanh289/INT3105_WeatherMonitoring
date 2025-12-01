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
git clone https://github.com/thanh289/INT3105_WeatherMonitoring.git
cd INT3105_WeatherMonitoring
```

### 2. Cài Đặt Backend Dependencies

```bash
npm install
```

### 3. Cài Đặt Frontend Dependencies

```bash
cd frontend
npm install
cd ..
```

### 4. Cấu Hình MongoDB

**Tùy Chọn A: MongoDB Local**

```bash
# Cài đặt MongoDB Community Edition
# https://www.mongodb.com/docs/manual/installation/

# Khởi động MongoDB service
mongod --dbpath /path/to/data/directory
```

**Tùy Chọn B: MongoDB Atlas (Cloud)**

1. Tạo tài khoản miễn phí tại [MongoDB Atlas](https://www.mongodb.com/cloud/atlas)
2. Tạo một cluster
3. Lấy connection string
4. Thêm địa chỉ IP vào whitelist

### 5. Lấy API Keys

#### OpenWeatherMap API (Primary)

1. Đăng ký tại [OpenWeatherMap](https://openweathermap.org/api)
2. Lấy API key miễn phí từ dashboard
3. Free tier: 1,000 calls/ngày (đủ dùng với cache)

#### WeatherAPI.com (Fallback)

1. Đăng ký tại [WeatherAPI.com](https://www.weatherapi.com/)
2. Lấy API key miễn phí
3. Free tier: 1,000,000 calls/tháng
4. **Lưu ý**: API này làm fallback khi OpenWeatherMap lỗi hoặc circuit breaker mở

---

## Cài Đặt Redis

Redis giúp tăng tốc độ phản hồi thông qua cache thông minh. Dưới đây là các tùy chọn cài đặt:

### Tùy Chọn 1: Docker

```bash
# Pull và chạy Redis trong container
docker run -d --name redis-weather -p 6379:6379 redis:alpine

# Kiểm tra đang chạy
docker ps | grep redis-weather

# Xem logs
docker logs redis-weather

# Dừng Redis
docker stop redis-weather

# Khởi động lại Redis
docker start redis-weather
```

---

### Tùy Chọn 2: Windows (Memurai)

1. Tải [Memurai](https://www.memurai.com/get-memurai) (Redis cho Windows)
2. Cài đặt file MSI
3. Khởi động Memurai service:

```powershell
# Khởi động service
net start Memurai

# Kiểm tra trạng thái
sc query Memurai

# Test kết nối
memurai-cli ping
# Phải trả về: PONG
```

**Memurai chạy mặc định trên port 6379**

---

### Tùy Chọn 3: Linux/macOS (Native)

**Ubuntu/Debian:**

```bash
sudo apt update
sudo apt install redis-server

# Khởi động Redis
sudo systemctl start redis-server

# Bật tự động khởi động
sudo systemctl enable redis-server

# Test
redis-cli ping
```

**macOS:**

```bash
# Dùng Homebrew
brew install redis

# Khởi động Redis
brew services start redis

# Test
redis-cli ping
```

---

### Tùy Chọn 4: Cloud Redis (Production)

**Khuyến nghị cho triển khai production:**

- **Redis Cloud**: [redis.com/try-free](https://redis.com/try-free/) - 30MB miễn phí
- **AWS ElastiCache**: Redis được quản lý trên AWS
- **Azure Cache for Redis**: Redis được quản lý trên Azure
- **Google Cloud Memorystore**: Redis được quản lý trên GCP

---

## Cấu Hình

### Backend Environment Variables

Tạo file `.env` trong thư mục gốc project:

```env
# Cấu hình MongoDB
MONGODB_URI=mongodb://localhost:27017/weather-monitoring
# Hoặc MongoDB Atlas:
# MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/weather-monitoring

# API Keys
OPENWEATHERMAP_API_KEY=your_openweathermap_api_key_here
WEATHERAPI_KEY=your_weatherapi_key_here

# Cấu hình Redis
REDIS_URL=redis://localhost:6379
# Cho Redis Cloud:
# REDIS_URL=redis://username:password@host:port

CACHE_TTL_SECONDS=300
PORT=5000
NODE_ENV=development

MAIL_ID=your_email@gmail.com
APP_PASS=your_app_specific_password

JWT_SECRET=your_super_secret_jwt_key_change_this_in_production
```

### Frontend Environment Variables

Tạo file `.env` trong thư mục `./frontend`:

```env
# API Base URL
VITE_API_BASE_URL=http://localhost:5000
```

---

## Chạy Ứng Dụng

### Chế Độ Development

**Terminal 1 - Backend:**

```bash
npm start
# Server chạy trên http://localhost:5000
```

**Terminal 2 - Frontend:**

```bash
cd frontend
npm run dev
# Frontend chạy trên http://localhost:5173
```

**Terminal 3 - Redis (nếu dùng Docker):**

```bash
docker start redis-weather
```

### Thiết Lập Lần Đầu

1. **Tạo Admin User:**

```bash
node backend/scripts/setAdmin.js your_email@example.com
```

2. **Sửa Database Indexes (nếu cần):**

```bash
node backend/scripts/fixCityIndexes.js
node backend/scripts/fixDailySummaryIndexes.js
```

3. **Test Hệ Thống:**

```bash
# Test Redis cache
node test-calculate-summary.js

# Kiểm tra health
curl http://localhost:5000/api/health
```
