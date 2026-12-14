# Spesifikasi Keselamatan Firestore (`security_spec.md`)

## 1. Invarian Data (Data Invariants)
1. **Pengasingan PII Pengguna**: Setiap dokumen `/users/{userId}` hanya boleh dibaca dan dikemas kini oleh pemilik `userId == request.auth.uid` (atau pentadbir disahkan). Tiada bacaan umum (`isSignedIn()` sahaja) dibenarkan pada mana-mana koleksi.
2. **Perkongsian Data Sekolah Berpusat (`schoolId`)**: Rekod dalam `/students`, `/disciplineCases`, dan `/schoolSettings` hanya boleh dibaca dan disenaraikan oleh guru terautentikasi dalam sekolah yang sama (`users/{uid}.data.schoolId == resource.data.schoolId`) dengan peranan yang sah (`pentadbir`, `guru_disiplin`, atau `guru_biasa`), atau pemilik asal rekod legasi, atau pentadbir sistem.
3. **Kawalan Tulis Berperanan (RBAC)**: Hanya `pentadbir` / `guru_disiplin` dalam sekolah yang sama dibenarkan menyunting maklumat induk murid, memadam rekod murid, memadam kes disiplin, atau mengemas kini status kes disiplin. Semua guru sekolah yang sama (`pentadbir`, `guru_disiplin`, dan `guru_biasa`) boleh menambah rekod murid baharu secara automatik apabila mendaftar kes, mendaftar kes disiplin baharu, dan mengemas kini mata demerit/status murid dalam batch yang sama.
4. **Integriti Rujukan Kes Disiplin**: Rekod kes dalam `/disciplineCases/{caseId}` tidak boleh diwujudkan tanpa dokumen murid yang sah di `/students/{studentDocId}` dalam `schoolId` yang sama (disahkan melalui `existsAfter`/`getAfter` bagi menyokong simpanan atomik murid baharu + kes dalam satu batch).
5. **Pengesahan Sesi & Identiti**: Semua operasi tulis memerlukan sesi Firebase Auth (`request.auth != null`), manakala semakan pentadbir e-mel (`isBootstrapAdmin`) mewajibkan `request.auth.token.email_verified == true`. Medan `ownerId` mesti sepadan dengan `request.auth.uid` semasa ciptaan dan tidak boleh diubah selepas dicipta.
6. **Kunci Keadaan Terminal**: Kes disiplin berstatus `Selesai` dikunci daripada pengubahsuaian oleh bukan pentadbir.
7. **Integriti Masa Pelayan & Medan Ketat**: Semua `createdAt` semasa ciptaan dan `updatedAt` semasa ciptaan/kemas kini mesti bersamaan `request.time`, semua rentetan disemak saiz maksimum, ID disemak dengan regex `^[a-zA-Z0-9_\-]+$`, dan `hasOnly()` menghalang medan hantu.

## 2. "Dirty Dozen" Payloads (12 Serangan Ujian)
1. **Identity Spoofing (Student)**: Cipta `/students/s1` dengan `ownerId: "other-uid"`. -> Mesti `PERMISSION_DENIED`.
2. **Shadow Field Injection (Student)**: Cipta `/students/s1` dengan medan tambahan `isAdmin: true`. -> Mesti `PERMISSION_DENIED`.
3. **Unverified Email Spoof**: Cipta `/schoolSettings/JBA1092` dengan `email_verified: false` walaupun e-mel sepadan pentadbir. -> Mesti `PERMISSION_DENIED`.
4. **Orphaned Discipline Case**: Cipta `/disciplineCases/c1` merujuk `studentDocId: "non-existent-student"`. -> Mesti `PERMISSION_DENIED`.
5. **Cross-School Student Reference in Case Create**: Cipta `/disciplineCases/c1` merujuk `studentDocId` milik `schoolId` berbeza. -> Mesti `PERMISSION_DENIED`.
6. **Role Self-Escalation (UserProfile)**: Kemas kini `/users/{uid}` untuk menaikkan `role` kepada `"pentadbir"` atau menukar `schoolId` yang sudah ditetapkan. -> Mesti `PERMISSION_DENIED`.
7. **PII Cross-User Read**: Pengguna A cuba `get` `/users/userB`. -> Mesti `PERMISSION_DENIED`.
8. **Blanket List Query Scraping**: Pengguna luar tanpa `users/{uid}.schoolId` sepadan atau tanpa penapis `where('schoolId', '==', ...)` cuba `list` `/students`. -> Mesti `PERMISSION_DENIED`.
9. **Resource Exhaustion / ID Poisoning**: Cipta `/students/<200-char-invalid-id!>` atau `description` melebihi 600 aksara. -> Mesti `PERMISSION_DENIED`.
10. **Client Timestamp Forgery**: Cipta `/disciplineCases/c1` dengan `createdAt` palsu yang bukan `request.time`. -> Mesti `PERMISSION_DENIED`.
11. **Terminal State Bypass**: Pengguna biasa atau guru disiplin cuba mengemas kini `/disciplineCases/c1` yang sudah berstatus `Selesai`. -> Mesti `PERMISSION_DENIED`.
12. **Immutable Field Tampering**: Pengguna cuba mengubah `ownerId`, `schoolId`, `createdAt`, atau `studentDocId` semasa kemas kini kes disiplin. -> Mesti `PERMISSION_DENIED`.
