-- Migration 0003: keep CBT answer keys out of student-delivered packages
-- The signed package_json now contains only prompts, options, and points.
-- correctIndex lives in answer_key_json and is used only for server-side grading.
ALTER TABLE cbt_packages ADD COLUMN answer_key_json TEXT;
