# Spesifikasi Keselamatan Firestore (`security_spec.md`)

## 1. Invarian Data (Data Invariants)
1. **Pengasingan Pemilikan & PII**: Setiap dokumen `/users/{userId}` hanya boleh dibaca dan dikemas kini oleh pemilik `userId == request.auth.uid` (atau pentadbir disahkan). Tiada bacaan umum (`isSignedIn()` sahaja) dibenarkan pada mana-mana koleksi.
2. **Integriti Rujukan Kes Disiplin**: Rekod kes dalam `/disciplineCases/{caseId}` tidak boleh diwujudkan tanpa dokumen murid yang sah di `/students/{studentDocId}` yang dimiliki oleh `request.auth.uid`.
3. **Pengesahan E-mel & Identiti**: Semua operasi tulis memerlukan `request.auth != null && request.auth.token.email_verified == true`. Medan `ownerId` atau `uid` mesti sepadan dengan `request.auth.uid` dan tidak boleh diubah selepas dicipta.
4. **Kunci Keadaan Terminal**: Kes disiplin berstatus `Selesai` dikunci daripada pengubahsuaian oleh pengguna biasa (hanya pentadbir boleh membuka semula atau membetulkan).
5. **Integriti Masa Pelayan**: Semua medan `createdAt` semasa ciptaan dan `updatedAt` semasa ciptaan/kemas kini mesti bersamaan `request.time`.
6. **Kawalan Saiz & Medan Ketat**: Semua rentetan disemak saiz maksimum, ID disemak dengan regex `^[a-zA-Z0-9_\-]+$`, dan `hasOnly()` digunakan untuk menghalang medan hantu (*shadow fields*).

## 2. "Dirty Dozen" Payloads (12 Serangan Ujian)
1. **Identity Spoofing (Student)**: Cipta `/students/s1` dengan `ownerId: "other-uid"`. -> Mesti `PERMISSION_DENIED`.
2. **Shadow Field Injection (Student)**: Cipta `/students/s1` dengan medan tambahan `isAdmin: true`. -> Mesti `PERMISSION_DENIED`.
3. **Unverified Email Spoof**: Cipta `/schoolSettings/u1` dengan `email_verified: false` walaupun e-mel sepadan pentadbir. -> Mesti `PERMISSION_DENIED`.
4. **Orphaned Discipline Case**: Cipta `/disciplineCases/c1` merujuk `studentDocId: "non-existent-student"`. -> Mesti `PERMISSION_DENIED`.
5. **Cross-Tenant Case Creation**: Cipta `/disciplineCases/c1` merujuk `studentDocId` milik pengguna lain. -> Mesti `PERMISSION_DENIED`.
6. **Role Self-Escalation (UserProfile)**: Cipta atau kemas kini `/users/{uid}` dengan `role: "pentadbir"` oleh bukan pentadbir. -> Mesti `PERMISSION_DENIED`.
7. **PII Cross-User Read**: Pengguna A cuba `get` `/users/userB`. -> Mesti `PERMISSION_DENIED`.
8. **Blanket List Query Scraping**: Pengguna A cuba `list` `/students` tanpa penapis `where('ownerId', '==', uid)`. -> Mesti `PERMISSION_DENIED`.
9. **Resource Exhaustion / ID Poisoning**: Cipta `/students/<200-char-invalid-id!>` atau `description` melebihi 600 aksara. -> Mesti `PERMISSION_DENIED`.
10. **Client Timestamp Forgery**: Cipta `/disciplineCases/c1` dengan `createdAt` palsu yang bukan `request.time`. -> Mesti `PERMISSION_DENIED`.
11. **Terminal State Bypass**: Pengguna biasa cuba mengemas kini `/disciplineCases/c1` yang sudah berstatus `Selesai`. -> Mesti `PERMISSION_DENIED`.
12. **Immutable Field Tampering**: Pengguna cuba mengubah `ownerId`, `createdAt`, atau `studentDocId` semasa kemas kini kes disiplin. -> Mesti `PERMISSION_DENIED`.
