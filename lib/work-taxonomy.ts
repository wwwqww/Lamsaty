export const workCategories = [
  { id: "technology", ar: "التقنية والاتصالات", fr: "Technologie et télécommunications", en: "Technology and telecom" },
  { id: "health", ar: "الصحة والطب", fr: "Santé et médecine", en: "Health and medicine" },
  { id: "education", ar: "التعليم والتدريب", fr: "Éducation et formation", en: "Education and training" },
  { id: "finance", ar: "المالية والبنوك", fr: "Finance et banque", en: "Finance and banking" },
  { id: "real_estate", ar: "العقار والهندسة", fr: "Immobilier et ingénierie", en: "Real estate and engineering" },
  { id: "legal", ar: "القانون والاستشارات", fr: "Droit et conseil", en: "Legal and consulting" },
  { id: "retail", ar: "التجارة والتجزئة", fr: "Commerce et vente au détail", en: "Retail and commerce" },
  { id: "hospitality", ar: "السياحة والضيافة", fr: "Tourisme et hôtellerie", en: "Tourism and hospitality" },
  { id: "creative", ar: "التصميم والإعلام", fr: "Design et médias", en: "Design and media" },
  { id: "industry", ar: "الصناعة والحرف", fr: "Industrie et artisanat", en: "Industry and crafts" },
  { id: "public", ar: "الإدارة والقطاع العام", fr: "Administration et secteur public", en: "Administration and public sector" },
  { id: "other", ar: "مجال آخر", fr: "Autre domaine", en: "Other" },
] as const;

export const workNatures = [
  { id: "employee", ar: "موظف", fr: "Salarié", en: "Employee" },
  { id: "freelancer", ar: "مستقل", fr: "Indépendant", en: "Freelancer" },
  { id: "entrepreneur", ar: "رائد أعمال / صاحب مشروع", fr: "Entrepreneur", en: "Entrepreneur" },
  { id: "business", ar: "شركة / مؤسسة", fr: "Entreprise / organisation", en: "Business / organization" },
  { id: "student", ar: "طالب / متدرب", fr: "Étudiant / stagiaire", en: "Student / trainee" },
  { id: "job_seeker", ar: "باحث عن عمل", fr: "En recherche d’emploi", en: "Job seeker" },
] as const;

export type WorkCategoryId = (typeof workCategories)[number]["id"];
export type WorkNatureId = (typeof workNatures)[number]["id"];
