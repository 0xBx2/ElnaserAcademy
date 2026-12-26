-- فهارس لقوايم الطلاب: الصفحة بتفلتر بالدور والمرحلة والصف وترتب بالتاريخ
CREATE INDEX "User_role_createdAt_idx" ON "User"("role", "createdAt");
CREATE INDEX "User_role_grade_stage_idx" ON "User"("role", "grade", "stage");
