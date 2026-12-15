# راهنمای راه‌اندازی و ورود محتوا

۱. فرض نسخه اول این است که برنامه، ویدیو و Nginx مسئول خواندن فایل روی یک ماشین هستند. اگر Nginx سازمانی روی ماشین دیگری است، یک Nginx داخلی سبک در سرور ویدیو قرار دهید تا همان‌جا فایل را بخواند. پراکسی مرزی فقط به ورودی داخلی متصل شود. TLS روی ورودی سازمان مدیریت می‌شود.

۲. مسیر /srv/streamcore/media را با دو زیرپوشه courses و singles خارج از ریشه عمومی وب بسازید. انتقال با حساب محدود SFTP و کلید SSH انجام شود. پوشه staging کنار media روی همان فایل‌سیستم باشد. فایل کامل را پس از اتمام انتقال از staging به مقصد منتقل کنید. از FTP ساده، دسترسی نوشتن عمومی، symlink و جایگزینی مستقیم فایل منتشرشده پرهیز کنید. برنامه و Nginx فقط حق خواندن و پیمایش داشته باشند. تصویر برند در فضای مجزای قابل نوشتن باشد.

۳. مسیر داخل کانتینر برنامه را فقط‌خواندنی mount کنید. پایگاه داده روی شبکه داخلی بماند. متغیرهای DATABASE_URL، APP_ORIGIN، MEDIA_ROOT، KAVENEGAR_API_KEY، KAVENEGAR_TEMPLATE، OTP_HMAC_SECRET و SESSION_SECRET از محیط امن تأمین شوند. فایل نمونه خالی از اسرار باشد. فقط برای توسعه و تست از ارسال‌کننده ساختگی استفاده شود. نام قالب و کلید واقعی برای آزمون پیامک لازم است.

۴. فایل `nginx/streamcore-upstream.conf` را در بلوک `http` و فایل `nginx/streamcore.conf` را در بلوک `server` بارگذاری کنید. Compose تولیدی دو نمونهٔ برنامه را روی پورت‌های محلی ۳۰۰۰ و ۳۰۰۱ منتشر می‌کند. اگر استقرار فقط یک نمونه دارد، همان نشانی را در upstream بگذارید. سقف `DB_POOL_MAX` برای هر نمونه است. جمع این سقف‌ها و سهم اتصال‌های مدیریت باید از `max_connections` دیتابیس کمتر بماند.

مسیر alias از دید پردازش Nginx است. هدر X-Accel-Redirect باید توسط همان Nginx که به دیسک دسترسی دارد پردازش شود. نمونهٔ زیر بخشی از بلوک `server` است.

    location ^~ /_private_media/ {
        internal;
        alias /srv/streamcore/media/;
        disable_symlinks on;
        autoindex off;
        types { video/mp4 mp4; }
        add_header Cache-Control "private, no-store" always;
    }

پیش از اعمال، هدرهای امنیتی ارث‌بری‌شده، مالکیت مسیر و تنظیم پراکسی را بازبینی و nginx -t را اجرا کنید. درخواست مستقیم مسیر داخلی باید ۴۰۴ بگیرد. درخواست مجاز با Range برابر bytes=0-1023 برای فایل بزرگ‌تر باید وضعیت ۲۰۶، Content-Range صحیح و ۱۰۲۴ بایت برگرداند. با کاربر غیرمجاز تکرار کنید.

۵. پس از مهاجرت دیتابیس، مدیر اول را با فرمان محلی بسازید. ابتدا یک دوره آزمایشی با دو فصل و یک ویدیوی مستقل ثبت کنید. شروع، پرش، بازگشت از موبایل و بازکردن لینک در مرورگر ناشناس را بررسی کنید. سپس ۲۰۰ فایل را وارد کنید. اگر شروع فایل کند است، وضعیت قرارگیری متادیتای MP4 را بررسی کنید. تبدیل خودکار در نسخه اول وجود ندارد.

۶. از دیتابیس، پوشه رسانه و فایل‌های برند نسخه پشتیبان خارج از سرور بگیرید. بازیابی را در محیط جداگانه با همان مسیرهای نسبی امتحان کنید. مصرف دیسک، ترافیک خروجی، خطای پخش و هزینه پیامک را پایش کنید. برای مثال ۸۰ پخش هم‌زمان با میانگین ۴ مگابیت بر ثانیه حدود ۳۲۰ مگابیت بر ثانیه بدون سربار مصرف می‌کند. اندازه نهایی سرور به فایل‌های واقعی وابسته است.

## ساخت ایمیج پشت پراکسی

فرمان معمول ساخت ایمیج `docker compose -f docker-compose.prod.yml build app` است. اگر پراکسی HTTPS در BuildKit قابل حل نیست، فایل `docker-compose.proxy.yml` را هم بارگذاری کنید. این فایل نام و IP همان پراکسی را به محیط ساخت اضافه می‌کند و CA را فقط در مراحل نصب بسته‌ها mount می‌کند.

در Codex Cloud، نمونهٔ زیر نام پراکسی را از `HTTPS_PROXY` می‌گیرد. فایل موقت ترکیب CA سیستمی و CA پراکسی را پس از ساخت پاک می‌کند.

```bash
build_ca=$(mktemp)
trap 'rm -f "$build_ca"' EXIT
cat /etc/ssl/certs/ca-certificates.crt "$CODEX_PROXY_CERT" > "$build_ca"
export STREAMCORE_BUILD_PROXY_CA="$build_ca"
export STREAMCORE_BUILD_PROXY_HOST=$(node -p 'new URL(process.env.HTTPS_PROXY).hostname')
export STREAMCORE_BUILD_PROXY_IP=$(node -e 'require("node:dns").lookup(process.argv[1], {family:4}, (error, ip) => { if (error) process.exit(1); console.log(ip); })' "$STREAMCORE_BUILD_PROXY_HOST")
export http_proxy="$HTTP_PROXY" https_proxy="$HTTPS_PROXY" no_proxy="$NO_PROXY"
docker compose -f docker-compose.prod.yml -f docker-compose.proxy.yml build app
```

برای راه‌اندازی ایمیج آماده، `docker compose -f docker-compose.prod.yml up -d --no-build --wait` را اجرا کنید. اگر فایل تنظیمات خارج از مسیر پروژه است، `STREAMCORE_ENV_FILE` را به مسیر مطلق آن تنظیم کنید و همان فایل را به `--env-file` هم بدهید. `MEDIA_ROOT` و `BRAND_ASSETS_ROOT` در تنظیمات Compose مسیرهای میزبان‌اند. برنامه داخل کانتینر از مسیرهای ثابت `/srv/streamcore/media` و `/srv/streamcore/assets` استفاده می‌کند.

## مراجع فنی

- [OpenSSH SFTP](https://man.openbsd.org/sftp)
- [Nginx internal](https://nginx.org/en/docs/http/ngx_http_core_module.html#internal)
- [HTTP Range](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Range_requests)
- [Kavenegar VerifyLookup](https://github.com/kavenegar/kavenegar-node)
- [ffprobe](https://ffmpeg.org/ffprobe.html)
