# Miyako Telegram JS 🤖

โปรเจคนี้คือ Telegram Bot ที่สร้างขึ้นด้วย **Cloudflare Workers** (TypeScript) โดยมีหน้าที่หลักคือการตรวจสอบและแก้ไขลิงก์ (URL Repair) ที่ถูกส่งเข้ามาในแชท เพื่อให้การแสดงผล Preview (Rich Embed) ทำงานได้ดีขึ้น หรือเปลี่ยนลิงก์ไปยังบริการที่รองรับการแสดงผลที่ดีกว่า

## คุณสมบัติหลัก (Features)

* **Link Repairing**: แก้ไขลิงก์ที่พิมพ์มาผิดหรือมีการเว้นวรรคแปลกๆ เช่น `http s://`, `( . )`, `( com )` ให้กลายเป็นลิงก์ที่ถูกต้อง
* **Social Media Optimization**:
  * เปลี่ยนลิงก์ `twitter.com` หรือ `x.com` เป็น `vxtwitter.com`, `fixupx.com` และ `cunnyx.com` เพื่อให้แสดงผล Preview บน Telegram ได้ครบถ้วน (เช่น วิดีโอหรือรูปภาพหลายรูป)
  * รองรับการจัดการลิงก์ Pixiv, Discord และการแปลง Twitter Handle (`@username`) ให้เป็นลิงก์อัตโนมัติ
* **Tracking Parameter Stripping**: ล้างพารามิเตอร์ติดตาม (เช่น `utm_*`, `fbclid`, `gclid`, `igsh`, `si`, `s`/`t` บน X/Twitter, `sp_atk`/`xptdk` บน Shopee, `spm`/`pvid` บน Lazada, `_t`/`_r` บน TikTok และอื่นๆ) โดยยังเก็บพารามิเตอร์สำคัญที่จำเป็นไว้ (เช่น `v`/`t`/`list` บน YouTube, `lang`/`q` บน X, `img_index` บน Instagram, `itemid`/`keyword` บน Shopee) และเก็บ `raw_text` ต้นฉบับใน D1 ตามเดิม
* **Unicode Normalization**: รองรับการแปลงตัวอักษรแบบ Full-width ให้เป็นตัวอักษรปกติ (NFKC)
* **Label Stripping**: ลบข้อความส่วนเกิน เช่น `Artist:`, `Cr.`, `linkdiscord:` ออกจากข้อความโดยอัตโนมัติ

## เทคโนโลยีที่ใช้ (Tech Stack)

* **Runtime**: Cloudflare Workers
* **Language**: TypeScript
* **Tooling**: Wrangler CLI
* **Testing**: Vitest

## การติดตั้งและใช้งาน (Setup & Usage)

1. **Clone โปรเจค**:

    ```bash
    git clone https://github.com/momoyuki/miyakotelegramjs
    cd miyakotelegramjs
    ```

2. **ติดตั้ง Dependencies**:

    ```bash
    npm install
    ```

3. **ตั้งค่า Environment Variables**:
    สร้างไฟล์ `.dev.vars` (สำหรับการทดสอบ Local) หรือตั้งค่า Secrets บน Cloudflare:
    * `TELEGRAM_BOT_TOKEN`: Token ของ Bot ที่ได้จาก @BotFather
    * `SECRETBOT`: Token ลับสำหรับตรวจสอบ Webhook (ส่งผ่าน Header `X-Telegram-Bot-Api-Secret-Token`)

4. **รันคำสั่งต่างๆ**:
    * `npm run dev`: รันเซิร์ฟเวอร์จำลองบนเครื่อง Local
    * `npm run test`: รัน Unit Test ด้วย Vitest
    * `npm run deploy`: Deploy โปรเจคขึ้น Cloudflare Workers

## โครงสร้างโปรเจค

* `src/index.ts`: ไฟล์หลักที่เก็บ Logic ของ Bot และการประมวลผล Webhook
* `src/tracking.ts`: โมดูลสำหรับล้าง Tracking Parameters ออกจาก URL
* `test/`: โฟลเดอร์เก็บไฟล์ทดสอบ (Unit Tests)
* `wrangler.json`: ไฟล์ตั้งค่าสำหรับ Cloudflare Workers

## การทำงานของ Webhook

Bot จะรอรับ Request ที่ Path `/telegram` และตรวจสอบ Secret Token ก่อนประมวลผลข้อความ หากพบลิงก์ที่ตรงตามเงื่อนไข จะส่งลิงก์ที่แก้ไขแล้วกลับไปยัง Chat ต้นทางทันที

## การเก็บประวัติข้อความ (D1) และหน้าเว็บ Admin (Cloudflare Zero Trust)

หากผูก **Cloudflare D1** (`MESSAGES_DB`) Bot จะบันทึก**ทุกข้อความตัวอักษร**ที่ส่งเข้ามา (ทั้งที่มีลิงก์และไม่มีลิงก์) โดยเก็บ:
* วันเวลาส่ง (`sent_at`) และเวลาที่ระบบรับ (`received_at`)
* ชื่อ, `@username`, และ User ID ของผู้ส่ง (รองรับ `sender_chat` สำหรับ Channel/Anonymous Admin) รวมถึง Chat ID/ชื่อแชท
* ข้อความต้นฉบับเต็ม (`raw_text`)
* ลิงก์ที่ตรวจพบ (`links`, `fixup_links`)

หน้าเว็บดูประวัติและค้นหาจะอยู่ที่ `/admin` และถูกบังคับตรวจสอบ JWT ของ **Cloudflare Zero Trust (Cloudflare Access)** แบบ RS256 ในฝั่ง Worker เอง (fail-closed: หากยังไม่ตั้งค่าจะตอบ `503`) โดยมีความสามารถ:
* **Export CSV / JSON** (`/admin/api/export`): ส่งออกข้อมูลตามตัวกรองปัจจุบัน (CSV มี UTF-8 BOM และป้องกัน formula injection)
* **ตัวกรองกลุ่มแชท / แท็ก / ปักหมุด / ช่วงเวลาด่วน** (`/admin/api/filters` และ `/admin/api/messages`): เลือกแชทหรือแท็กจาก Dropdown กรองเฉพาะที่ปักหมุดหรือมีลิงก์ และกดช่วงเวลาด่วน (วันนี้ / 7 วัน / เดือนนี้)
* **หน้า Analytics** (`/admin/api/analytics`): กราฟแท่ง SVG จำนวนข้อความรายวัน (รองรับเขตเวลาท้องถิ่น), สัดส่วนโดเมน (`X / Twitter`, `Pixiv`, `Discord` ฯลฯ), Top ผู้ส่ง และ Top แชท/กลุ่ม
* **จัดการข้อความรายรายการ** (`PATCH` / `DELETE /admin/api/messages/:id`): ติดแท็ก, เขียนโน้ต, ปักหมุดไว้ด้านบนสุด และลบรายการได้โดยตรง (พร้อมตรวจ Same-Origin CSRF)

### ขั้นตอนการตั้งค่าใช้งานจริง

1. **สร้างฐานข้อมูล D1 และรัน Migration**:
   ```bash
   npx wrangler d1 create miyako-messages
   ```
   นำ `database_id` ที่ได้ไปใส่ใน `wrangler.json` (`d1_databases`) หรือผูกผ่าน Cloudflare Dashboard (`Settings > Bindings > D1 database` ตั้งชื่อ binding เป็น `MESSAGES_DB`) จากนั้นสร้าง/อัปเดตตาราง (รวมถึง `migrations/0002_add_message_annotations.sql` สำหรับแท็ก/โน้ต/ปักหมุด ซึ่งระบบรองรับการเพิ่มคอลัมน์อัตโนมัติแบบ zero-downtime หากตารางเดิมยังเป็นเวอร์ชัน `0001`):
   ```bash
   npx wrangler d1 migrations apply miyako-messages --remote
   ```

2. **ผูก Custom Domain กับ Worker**:
   ไปที่ Cloudflare Dashboard → **Workers & Pages** → `miyakotelegramjs` → **Settings** → **Domains & Routes** → กด **Add** → **Custom Domain** (เช่น `bot.yourdomain.com`)  
   *(จำเป็นต้องใช้ Custom Domain เพราะ Cloudflare Zero Trust Access ไม่ครอบโดเมนฟรี `*.workers.dev`)*

3. **ตั้งค่า Cloudflare Zero Trust Access**:
   * เข้า **Cloudflare Zero Trust** → **Access** → **Applications** → **Add an application** → เลือก **Self-hosted**
   * กำหนด Domain เป็น `<custom-domain>` และ Path เป็น **`admin`** *(**ห้าม**ครอบ path `/telegram` มิฉะนั้น Telegram Webhook จะถูกบล็อก)*
   * กำหนด Policy ให้เฉพาะอีเมล/กลุ่มของคุณเข้าถึงได้
   * หลังบันทึก ให้คัดลอก **Application Audience (AUD) Tag** และ **Team Domain** (`<your-team>.cloudflareaccess.com`)

4. **ตั้งค่าตัวแปรใน Worker**:
   เพิ่มใน `wrangler.json` (`vars`) หรือ Cloudflare Dashboard (`Settings > Variables and Secrets`):
   * `CF_ACCESS_TEAM_DOMAIN`: `<your-team>.cloudflareaccess.com`
   * `CF_ACCESS_AUD`: `<AUD Tag ของ Access Application>`
   จากนั้น deploy Worker แล้วเปิดใช้งานได้ที่ `https://<custom-domain>/admin`

