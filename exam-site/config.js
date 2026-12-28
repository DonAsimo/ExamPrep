// ЗДЕСЬ меняются название сайта и список предметов.
const CONFIG = {
  title: "ExamPrep",
  subtitle: "Платформа для самотестирования и подготовки к экзаменам",
  university: "",   // впишите название университета
  // баллы
  score: { right: 2, wrong: -1, skip: 0 },
  subjects: [
    { id: "graphics", name: "Компьютерная графика", semester: "Экзамены",
      teacher: "", groups: ["759КМ"], file: "questions/graphics.txt" },
    { id: "os", name: "Операционные системы", semester: "Экзамены",
      teacher: "", groups: ["759КМ", "759ITS"], file: "questions/os.txt" },
    { id: "ai", name: "Искусственный интеллект", semester: "Экзамены",
      teacher: "", groups: [], file: "questions/ai.txt" },
    { id: "web", name: "Веб-программирование (PHP)", semester: "Экзамены",
      teacher: "", groups: [], file: "questions/web.txt" }
  ]
};
