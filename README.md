# Dashboard Pengurusan Disiplin Murid Sekolah (E-DISIPLIN)

Sistem pengurusan disiplin murid rasmi untuk **SK Sri Pulai Perdana (JBA1092)** · **Sesi Akademik 2027** yang menyokong paparan **komputer riba (laptop)** dan **telefon pintar**.

---

## Cara Paparkan Sebagai Laman Web di GitHub (GitHub Pages)

Repositori ini telah dikonfigurasi supaya terus boleh dibina dan dipaparkan melalui **GitHub Pages**:

1. Muat naik semua fail projek ini ke repositori GitHub anda (branch `main`).
2. Di GitHub, buka **Settings -> Pages**.
3. Di bawah **Build and deployment -> Source**, pilih **GitHub Actions**.
4. Aliran kerja `.github/workflows/deploy.yml` akan membina aplikasi secara automatik dan menerbitkan pautan web rasmi anda (`https://<username>.github.io/<nama-repo>/`).
5. **Penting untuk Log Masuk Google (Firebase):**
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
