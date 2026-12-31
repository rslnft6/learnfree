INSERT OR IGNORE INTO search_benchmark_cases
(id, query, language, field, expected_source, expected_type, minimum_relevance)
VALUES
('bench-physics-quantum', 'فيزياء الكم', 'ar', 'physics', 'OpenAlex', 'research', 0.6),
('bench-math-calculus', 'calculus derivatives', 'en', 'mathematics', 'OpenAlex', 'research', 0.6),
('bench-medicine-cancer', 'cancer molecular biology', 'en', 'medicine', 'PubMed', 'research', 0.6),
('bench-cs-python', 'python programming for beginners', 'en', 'computer science', 'freeCodeCamp', 'course', 0.6),
('bench-ar-astronomy', 'الفلك والكواكب', 'ar', 'astronomy', 'OpenAlex', 'research', 0.6),
('bench-ar-excel', 'تعلم Excel للمبتدئين', 'ar', 'digital skills', 'GCFGlobal', 'course', 0.6),
('bench-ar-business', 'أساسيات إدارة الأعمال', 'ar', 'business', 'OpenStax', 'course', 0.6),
('bench-eng-english', 'English grammar and pronunciation', 'en', 'language', 'BBC Learning English', 'course', 0.6),
('bench-data-open', 'open climate dataset', 'en', 'data', 'Zenodo', 'dataset', 0.6),
('bench-books-heritage', 'digital Arabic heritage manuscripts', 'en', 'heritage', 'Internet Archive', 'heritage', 0.6);
