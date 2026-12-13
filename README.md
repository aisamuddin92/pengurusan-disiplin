# Dashboard Pengurusan Disiplin Murid Sekolah (E-DISIPLIN)

Sistem pengurusan disiplin murid rasmi untuk **SK Sri Pulai Perdana (JBA1092)** · **Sesi Akademik 2027** yang menyokong paparan **komputer riba (laptop)** dan **telefon pintar**.

---

## Cara Paparkan Sebagai Laman Web di GitHub (GitHub Pages)

Repositori ini telah dilengkapi dengan folder binaan statik siap guna (`docs/` dan `dist/`) serta aliran kerja GitHub Actions supaya boleh dibaca terus oleh GitHub:

### Pilihan A — Baca Terus dari Folder `/docs` (Paling Mudah)
1. Muat naik semua fail projek ini ke repositori GitHub anda (branch `main`).
2. Di GitHub, buka **Settings -> Pages**.
3. Di bawah **Build and deployment -> Source**, pilih **Deploy from a branch**.
4. Pilih branch **`main`** dan folder **`/docs`**, kemudian klik **Save**.

### Pilihan B — Bina Secara Automatik melalui GitHub Actions
1. Di GitHub, buka **Settings -> Pages**.
2. Di bawah **Build and deployment -> Source**, pilih **GitHub Actions**.
3. Setiap kali kod dihantar ke `main`, `.github/workflows/deploy.yml` akan membina dan menerbitkan laman secara automatik.

### Penting untuk Log Masuk Google (Firebase)
- Buka **Firebase Console -> Authentication -> Settings -> Authorized domains**.
- Klik **Add domain** dan masukkan domain GitHub Pages anda (contoh: `<username>.github.io`).

---

## Cara Jalankan Secara Penuh dengan Pelayan Node.js (Render / Railway / VPS)

Sekiranya anda ingin menjalankan aplikasi bersama pelayan Express (`server.ts`):

1. Tetapkan pemboleh ubah persekitaran (*Environment Variables*):
   - `ADMIN_DISCIPLINE_PASSCODE`
   - `TEACHER_PASSCODE`
   - `SESSION_SECRET` (minimum 16 aksara rawak)
2. Jalankan arahan binaan dan pelayan:
   ```bash
   npm install
   npm run build
   npm start
   ```
