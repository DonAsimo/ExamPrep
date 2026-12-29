// ЗДЕСЬ меняются название сайта и список предметов.
const CONFIG = {
  title: "Зачётка",
  subtitle: "Платформа для самотестирования и подготовки к экзаменам",
  university: "ODLAR YURDU",   // впишите название университета
  // баллы
  score: { right: 2, wrong: -3, skip: -2 },
  subjects: [
    { id: "graphics", name: "Компьютерная графика", semester: "Экзамены",
      teacher: "", groups: ["759КМ", "759ITS"], file: "questions/graphics.txt" },
    { id: "os", name: "Операционные системы", semester: "Экзамены",
      teacher: "", groups: ["759КМ", "759ITS"], file: "questions/os.txt" },
    { id: "ai", name: "Искусственный интеллект", semester: "Экзамены",
      teacher: "", groups: ["759ITS"], file: "questions/ai.txt" },
    { id: "web", name: "Веб-программирование (PHP)", semester: "Экзамены",
      teacher: "", groups: ["759ITS"], file: "questions/web.txt" },
    { id: "networks", name: "Компьютерные сети 2", semester: "Экзамены",
      teacher: "", groups: ["759КМ", "759ITS"], file: "networks.txt" },
    { id: "oop", name: "Объектно-ориентированное программирование 2", semester: "Экзамены",
      teacher: "", groups: ["759КМ"], file: "oop.txt" },
    { id: "sysprog", name: "Системное программирование", semester: "Экзамены",
      teacher: "", groups: ["759КМ"], file: "sysprog.txt" }
  ]
};
