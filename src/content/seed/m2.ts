import type { ModuleContentInput } from "../schema";

/** M2 «1:1 и обратная связь». Source draft: docs/design/track-curriculum.md */
export const m2: ModuleContentInput = {
  slug: "one-on-one",
  order: 2,
  title: "1:1 и обратная связь",
  summary: "Встреча один на один принадлежит сотруднику. Учимся давать обратную связь по SBI и не прятаться в «сэндвич».",
  theory: {
    blocks: [
      {
        type: "text",
        id: "one-on-one",
        title: "1:1 — встреча сотрудника, а не статус-отчёт",
        body:
          "Энди Гроув и Майкл Лопп сходятся в главном: 1:1 существует для человека, а не для задач.\n\n• Регулярно — раз в одну-две недели, и не отменять.\n• Повестку задаёт сотрудник.\n• Темы: как дела на самом деле, рост, что мешает, обратная связь в обе стороны.",
      },
      { type: "tip", id: "tip-standup", body: "Если на 1:1 вы обсуждаете только статус задач — это был стендап, только дорогой." },
      {
        type: "question",
        id: "q-fine",
        prompt: "Сотрудник третий раз подряд говорит «всё нормально». Что делать?",
        options: [
          { id: "open", text: "Задавать открытые вопросы и слушать" },
          { id: "trust", text: "Поверить и сократить встречи" },
          { id: "push", text: "Сказать, что ты видишь проблему, и потребовать объяснений" },
        ],
        correct: "open",
        explanation: "«Что сейчас забирает больше всего сил?» работает лучше, чем «как дела?» — и молчание после вопроса тоже часть ответа.",
      },
      {
        type: "text",
        id: "sbi",
        title: "Модель SBI",
        body:
          "Situation — когда и где это было.\nBehavior — наблюдаемое действие, без оценок и догадок о намерениях.\nImpact — последствия для людей и работы.\n\nПосле — вопрос: «Как ты это видишь?» Похвалу тоже даём по SBI: конкретная похвала закрепляет нужное поведение.",
      },
      {
        type: "widget",
        id: "sbi-builder",
        kind: "sbi-builder",
        title: "SBI-конструктор",
        config: {
          slots: ["situation", "behavior", "impact"],
          fragments: [
            { id: "s-ok", slot: "situation", text: "Во вторник в ревью PR Тима" },
            { id: "s-trap", slot: "situation", text: "Как обычно в последнее время", trap: true, why: "Обобщение вместо конкретного момента." },
            { id: "b-ok", slot: "behavior", text: "ты написал «код уровня стажёра»" },
            { id: "b-trap1", slot: "behavior", text: "ты вёл себя токсично", trap: true, why: "Оценка личности, а не наблюдаемое действие." },
            { id: "b-trap2", slot: "behavior", text: "ты специально его унизил", trap: true, why: "Догадка о намерениях — её нельзя наблюдать." },
            { id: "i-ok", slot: "impact", text: "После этого Тим перестал задавать вопросы и попросил другого ревьюера." },
            { id: "i-trap", slot: "impact", text: "Из-за тебя вся команда страдает.", trap: true, why: "Преувеличение: «вся команда» и «страдает» не наблюдались." },
          ],
          answer: { situation: "s-ok", behavior: "b-ok", impact: "i-ok" },
        },
      },
      {
        type: "text",
        id: "candor",
        title: "Radical Candor",
        body:
          "Ким Скотт предлагает две оси: «лично забочусь» и «говорю прямо».\n\n• Забочусь и говорю прямо — радикальная откровенность.\n• Забочусь, но молчу — разрушительная эмпатия.\n• Не забочусь, но говорю прямо — агрессивная прямота.\n• Не забочусь и молчу — манипулятивная неискренность.",
      },
      {
        type: "widget",
        id: "candor-sort",
        kind: "quadrant-sort",
        title: "Разложи реплики по квадрантам",
        config: {
          quadrants: ["radical-candor", "ruinous-empathy", "obnoxious-aggression", "manipulative-insincerity"],
          items: [
            { id: "a", text: "«Планка у тебя верная, но форма ранит людей. Давай разберём, как сказать иначе»", quadrant: "radical-candor" },
            { id: "b", text: "«Да ладно, всё нормально» — хотя релиз сорван из-за этой ошибки", quadrant: "ruinous-empathy" },
            { id: "c", text: "«Это код уровня стажёра, переписывай»", quadrant: "obnoxious-aggression" },
            { id: "d", text: "Хвалить в лицо, а начальству жаловаться за спиной", quadrant: "manipulative-insincerity" },
            { id: "e", text: "«На демо ты дважды перебил Симу. Похоже, она не успела договорить. Что думаешь?»", quadrant: "radical-candor" },
            { id: "f", text: "Промолчать о проблеме, чтобы не портить пятничное настроение", quadrant: "ruinous-empathy" },
            { id: "g", text: "Высмеять ошибку коллеги в общем чате", quadrant: "obnoxious-aggression" },
            { id: "h", text: "«Отличная работа!» — без единой подробности, чтобы просто отстали", quadrant: "manipulative-insincerity" },
          ],
        },
      },
      {
        type: "tip",
        id: "tip-private",
        body: "Хвали публично, критикуй наедине. И быстро: фидбек через месяц — это уже археология. «Сэндвич» не работает: суть тонет, а похвала превращается в сигнал «сейчас будет плохое».",
      },
      {
        type: "text",
        id: "upward",
        title: "Обратная связь вверх и feedforward",
        body:
          "Руководителю тоже нужна обратная связь — по той же SBI, с конкретным предложением. А feedforward (Маршалл Голдсмит) смотрит вперёд: «В следующий раз попробуй…» вместо разбора прошлого.",
      },
      {
        type: "question",
        id: "q-behavior",
        prompt: "Какая фраза описывает поведение, а не оценку?",
        options: [
          { id: "obs", text: "«Ты перебил Симу дважды на демо»" },
          { id: "rude", text: "«Ты был грубым на демо»" },
          { id: "never", text: "«Ты никогда не даёшь людям договорить»" },
        ],
        correct: "obs",
        explanation: "Это можно было увидеть и посчитать. «Грубый» — оценка, «никогда» — обобщение.",
      },
    ],
  },
  scenario: {
    title: "Неделя один на один",
    start: "n1",
    startMeters: { morale: 50, trust: 50, deadline: 55 },
    nodes: [
      {
        type: "choice",
        id: "n1",
        speaker: "tim",
        text: "Рыжик пишет Тиму в ревью: «код уровня стажёра, переписывай». Тим тихо просит сменить ему ревьюера.",
        choices: [
          { id: "chat", text: "Написать в общий чат «давайте вежливее»", effects: { morale: -5, trust: -5 }, next: "n2" },
          { id: "prepare", text: "Подготовить SBI к 1:1 с Рыжиком", effects: { trust: 5 }, next: "n3" },
          { id: "adults", text: "«Взрослые, разберутся»", effects: { morale: -10 }, next: "n2" },
        ],
      },
      {
        type: "choice",
        id: "n2",
        speaker: "ryzhik",
        text: "Тим прячет вопросы, Рыжик снова резок в соседнем PR.",
        choices: [
          { id: "private", text: "Срочно поговорить с Рыжиком наедине", effects: {}, next: "n3" },
          { id: "public", text: "Одёрнуть Рыжика публично в треде PR", effects: { trust: -10, morale: -5 }, next: "n4" },
        ],
      },
      {
        type: "choice",
        id: "n3",
        speaker: "ryzhik",
        text: "1:1 с Рыжиком. Как сформулируешь?",
        choices: [
          { id: "sbi", text: "«Во вторник в ревью PR Тима ты написал „код уровня стажёра“. После этого Тим перестал задавать вопросы. Как ты это видишь?»", effects: { trust: 10, morale: 10 }, next: "n5" },
          { id: "sandwich", text: "Похвалить, вставить замечание, снова похвалить", effects: { morale: -5 }, next: "n4" },
          { id: "label", text: "«Ты токсичный»", effects: { trust: -15 }, next: "n4" },
        ],
      },
      {
        type: "choice",
        id: "n4",
        speaker: "ryzhik",
        text: "Рыжик: «Я просто честный. Код правда плохой».",
        choices: [
          { id: "candor", text: "«Планка у тебя верная, проблема в форме. Хочу, чтобы ты стал Тиму ментором»", effects: { trust: 10 }, next: "n5" },
          { id: "drop", text: "«Ладно, забудь»", effects: { morale: -10 }, next: "n5" },
          { id: "threaten", text: "Пригрозить плохой оценкой на ревью", effects: { trust: -10 }, next: "n5" },
        ],
      },
      {
        type: "choice",
        id: "n5",
        speaker: "ryzhik",
        text: "Рыжик в конце встречи: «А что мне нужно, чтобы стать сеньором?»",
        choices: [
          { id: "gap", text: "Честно назвать пробел: менторство — часть роли сеньора", effects: { trust: 10 }, next: "n6" },
          { id: "later", text: "«Скоро обсудим»", effects: { trust: -10 }, next: "n6" },
        ],
      },
      {
        type: "choice",
        id: "n6",
        speaker: "osya",
        text: "1:1 с Осей: камера выключена, «всё нормально», хотя дедлайны сорваны.",
        choices: [
          { id: "status", text: "Пройтись по статусам задач", effects: { deadline: 5, trust: -5 }, next: "n7" },
          { id: "listen", text: "«Что сейчас забирает больше всего сил?» — и слушать", effects: { trust: 10 }, next: "n8" },
          { id: "cancel", text: "Отменить 1:1 — раз всё нормально", effects: { trust: -10 }, next: "n7" },
        ],
      },
      {
        type: "choice",
        id: "n7",
        speaker: "osya",
        text: "Ночью Ося пропустил дежурство, случился инцидент.",
        choices: [
          { id: "blame", text: "Разнести его в общем чате", effects: { morale: -15 }, next: "n8" },
          { id: "sbi", text: "Наедине, по SBI, и спросить, что происходит", effects: { trust: 5 }, next: "n8" },
        ],
      },
      {
        type: "choice",
        id: "n8",
        speaker: "osya",
        text: "Ося признаётся: три месяца он дежурит один.",
        choices: [
          { id: "fix", text: "Пересобрать график дежурств и эскалировать Аркадию Палычу", effects: { morale: 10, deadline: -5 }, next: "n9" },
          { id: "endure", text: "«Потерпи до релиза»", effects: { morale: -10, trust: -10 }, next: "n9" },
          { id: "dayoff", text: "Дать отгулы, ничего не меняя в графике", effects: { morale: 5 }, next: "n9" },
        ],
      },
      {
        type: "choice",
        id: "n9",
        speaker: "arkady",
        text: "Аркадий Палыч: «Как тебе мой новый еженедельный отчёт?» Отчёт съедает у команды три часа в неделю.",
        choices: [
          { id: "upward", text: "По SBI — и с предложением, как сократить", effects: { trust: 5, deadline: 5 }, next: "router" },
          { id: "flatter", text: "«Всё отлично»", effects: { deadline: -5 }, next: "router" },
          { id: "complain", text: "Пожаловаться на отчёт в командном чате", effects: { trust: -5 }, next: "router" },
        ],
      },
      {
        type: "router",
        id: "router",
        branches: [
          { when: [{ meter: "trust", op: ">=", value: 65 }, { meter: "morale", op: ">=", value: 55 }], next: "e1" },
          { when: [{ meter: "morale", op: ">=", value: 50 }], next: "e2" },
        ],
        otherwise: "e3",
      },
      { type: "ending", id: "e1", title: "Кот, которому доверяют", stars: 3, text: "Рыжик менторит Тима, дежурства идут по графику, а Аркадий Палыч урезал отчёт. Команда знает: с тобой можно говорить честно." },
      { type: "ending", id: "e2", title: "Тихая гавань", stars: 2, text: "Спокойно, но часть разговоров ты так и не провёл. Проблемы не исчезли — они ждут." },
      { type: "ending", id: "e3", title: "Минное поле", stars: 1, text: "Рыжик просит перевод в другую команду, Ося на больничном. Обратная связь, которую не дали вовремя, вернулась с процентами." },
    ],
  },
  quiz: {
    perAttempt: 8,
    pool: [
      {
        type: "single", id: "q1", topic: "SBI",
        prompt: "Что означает SBI?",
        options: [ { id: "sbi", text: "Situation — Behavior — Impact" }, { id: "sbr", text: "Strength — Behavior — Result" }, { id: "spi", text: "Situation — Personality — Improvement" }, { id: "sbs", text: "Start — Body — Summary" } ],
        correct: "sbi", explanation: "Ситуация, наблюдаемое поведение, последствия.",
      },
      {
        type: "single", id: "q2", topic: "SBI",
        prompt: "Какая формулировка корректна по SBI?",
        options: [
          { id: "ok", text: "«На вчерашнем демо ты дважды перебил Симу, и она не успела показать свою часть»" },
          { id: "eval", text: "«Ты небрежно отнёсся к демо»" },
          { id: "always", text: "«Ты всегда перебиваешь людей»" },
          { id: "intent", text: "«Ты хотел выставить Симу в плохом свете»" },
        ],
        correct: "ok", explanation: "Конкретный момент, наблюдаемое действие и последствие. Остальные варианты — оценка, обобщение и догадка о намерениях.",
      },
      {
        type: "truefalse", id: "q3", topic: "SBI",
        prompt: "SBI подходит и для похвалы.",
        correct: true, explanation: "Конкретная похвала показывает, какое именно поведение стоит повторять.",
      },
      {
        type: "single", id: "q4", topic: "1:1",
        prompt: "Чья повестка на встрече 1:1?",
        options: [ { id: "emp", text: "Сотрудника" }, { id: "lead", text: "Лида" }, { id: "pm", text: "Менеджера проекта" }, { id: "none", text: "Повестка не нужна" } ],
        correct: "emp", explanation: "1:1 существует для человека: он приносит то, что важно ему.",
      },
      {
        type: "multi", id: "q5", topic: "1:1",
        prompt: "Что из перечисленного — антипаттерны 1:1?",
        options: [ { id: "status", text: "Превращать встречу в статус-отчёт" }, { id: "cancel", text: "Регулярно её отменять" }, { id: "open", text: "Задавать открытые вопросы" }, { id: "agenda", text: "Отдавать повестку сотруднику" } ],
        correct: ["status", "cancel"], explanation: "Статусы — для стендапа, а отменённая встреча говорит «ты не приоритет».",
      },
      {
        type: "single", id: "q6", topic: "Radical Candor",
        prompt: "Какие две оси у Radical Candor?",
        options: [ { id: "ok", text: "«Лично забочусь» и «говорю прямо»" }, { id: "speed", text: "«Быстро» и «качественно»" }, { id: "power", text: "«Власть» и «ответственность»" }, { id: "skill", text: "«Компетентность» и «вовлечённость»" } ],
        correct: "ok", explanation: "Последний вариант — оси Херси — Бланшара из первого модуля.",
      },
      {
        type: "match", id: "q7", topic: "Radical Candor",
        prompt: "Сопоставь сочетание и название квадранта.",
        left: [ { id: "care-direct", text: "Забочусь и говорю прямо" }, { id: "care-silent", text: "Забочусь, но молчу" }, { id: "nocare-direct", text: "Не забочусь, но говорю прямо" }, { id: "nocare-silent", text: "Не забочусь и молчу" } ],
        right: [ { id: "rc", text: "Радикальная откровенность" }, { id: "re", text: "Разрушительная эмпатия" }, { id: "oa", text: "Агрессивная прямота" }, { id: "mi", text: "Манипулятивная неискренность" } ],
        pairs: { "care-direct": "rc", "care-silent": "re", "nocare-direct": "oa", "nocare-silent": "mi" },
        explanation: "Разрушительная эмпатия — самая частая ошибка новых лидов: из доброты молчат о важном.",
      },
      {
        type: "single", id: "q8", topic: "Radical Candor",
        prompt: "Как называется квадрант «забочусь, но молчу»?",
        options: [ { id: "re", text: "Разрушительная эмпатия" }, { id: "rc", text: "Радикальная откровенность" }, { id: "mi", text: "Манипулятивная неискренность" }, { id: "oa", text: "Агрессивная прямота" } ],
        correct: "re", explanation: "Доброта без прямоты лишает человека шанса исправиться.",
      },
      {
        type: "single", id: "q9", topic: "Формат фидбека",
        prompt: "Почему «сэндвич» часто не работает?",
        options: [ { id: "lost", text: "Суть теряется, а похвала начинает звучать как прелюдия к критике" }, { id: "long", text: "Он слишком длинный" }, { id: "rude", text: "Он слишком резкий" }, { id: "works", text: "Он всегда работает" } ],
        correct: "lost", explanation: "Люди быстро учатся ждать «но» после похвалы.",
      },
      {
        type: "single", id: "q10", topic: "Формат фидбека",
        prompt: "Где и когда давать корректирующую обратную связь?",
        options: [ { id: "private-soon", text: "Наедине и вскоре после события" }, { id: "public", text: "Публично, чтобы все сделали выводы" }, { id: "review", text: "Раз в полгода на ревью" }, { id: "never", text: "Лучше не давать" } ],
        correct: "private-soon", explanation: "Наедине — чтобы не унижать, вскоре — пока все помнят детали.",
      },
      {
        type: "truefalse", id: "q11", topic: "Формат фидбека",
        prompt: "Feedforward — это подробный разбор прошлых ошибок.",
        correct: false, explanation: "Feedforward смотрит вперёд: предложения на будущее вместо разбора прошлого.",
      },
      {
        type: "single", id: "q12", topic: "1:1",
        prompt: "Сотрудник на 1:1 отвечает «всё нормально», но дедлайны сорваны. Лучший следующий шаг?",
        options: [ { id: "ask", text: "Спросить, что сейчас забирает больше всего сил, и слушать" }, { id: "status", text: "Пройтись по статусам задач" }, { id: "cancel", text: "Отменить следующие 1:1 — раз всё нормально" }, { id: "hr", text: "Сразу передать вопрос в HR" } ],
        correct: "ask", explanation: "Открытый вопрос даёт пространство рассказать о настоящей проблеме.",
      },
    ],
  },
};
