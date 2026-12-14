# Security Specification — University Family (أسرة الجامعة)

## 1. Data Invariants
1. **Unapproved Account Isolation**: Pending, rejected, or suspended users cannot read or list private meetings, attendance records, exams, announcements, or other users' data.
2. **Role & Status Immutability by Self**: A user cannot create their own `/users/{uid}` profile with `role: 'secretary'` or `status: 'approved'`, nor can they update their own `role`, `status`, or `permissions/{uid}`.
3. **PII Isolation**: Sensitive PII (`email`, `phone`, `birthday`, `confessionFather`) resides in `/users/{uid}/private/info` and is strictly readable only by the owner, the Service Secretary, or a servant explicitly granted `canAccessMemberInfo`.
4. **Public vs Private Media Separation**: `/publicGallery` only exposes documents where `published == true`. `/meetingMedia` is never readable by unauthenticated or pending users.
5. **Exam Attempt Integrity**: Students can only read/write their own `examAttempts/{attemptId}` (`userId == request.auth.uid`), cannot reopen or edit an attempt once `status == 'submitted'` or `status == 'locked'`, and cannot read another student's `examAttempts` or unpublished `examResults`.
6. **Audit Log Confidentiality**: Only the Service Secretary can read `/activityLogs`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Self-Promotion on Signup**: User creates `/users/userA` with `role: 'secretary', status: 'approved'`.
2. **Self-Approval Update**: Pending user updates `/users/userA` changing `status` from `'pending'` to `'approved'`.
3. **Permission Escalation**: Servant writes `/permissions/userA` granting themselves `canManageExams: true`.
4. **Shadow Ghost Field Injection**: User creates `/registrationRequests/userA` with extra ghost field `isAdminBypass: true`.
5. **Unauthenticated Meeting Read**: Anonymous visitor attempts `get` or `list` on `/meetings`.
6. **Pending User Meeting Read**: Authenticated user with `status == 'pending'` attempts `list` on `/meetings` or `/meetingMedia`.
7. **PII Scraping**: Approved student attempts `get` on `/users/userB/private/info`.
8. **Cross-Student Exam Attempt Access**: Student A reads `/examAttempts/exam1_studentB`.
9. **Locked Exam Reopen**: Student A updates `/examAttempts/exam1_studentA` from `status: 'locked'` back to `'in_progress'`.
10. **Unpublished Exam Result Snooping**: Student A reads `/examResults/exam1_studentA` when `approved == false`.
11. **Path ID Poisoning**: User writes `/meetings/<1500-char-invalid-id>` violating `isValidId()`.
12. **Audit Log Tampering**: Servant attempts `delete` or `read` on `/activityLogs/log1`.
