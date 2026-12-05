(() => {
  const fileInput = document.getElementById("file-input");
  const dropZone = document.getElementById("drop-zone");
  const statusMessage = document.getElementById("status-message");
  const library = document.getElementById("library");
  const questionList = document.getElementById("question-list");
  const searchInput = document.getElementById("search-input");
  const typeFilter = document.getElementById("type-filter");
  const topicFilter = document.getElementById("topic-filter");
  const dataset = { questions: [], source: null, fileName: "" };

  document.getElementById("browse-button").addEventListener("click", () => fileInput.click());
  document.getElementById("upload-button").addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", () => {
    if (fileInput.files.length) loadFile(fileInput.files[0]);
    fileInput.value = "";
  });
  document.getElementById("reset-button").addEventListener("click", reset);
  document.getElementById("clear-filters").addEventListener("click", clearFilters);
  searchInput.addEventListener("input", renderQuestions);
  typeFilter.addEventListener("change", renderQuestions);
  topicFilter.addEventListener("change", renderQuestions);

  ["dragenter", "dragover"].forEach((eventName) => {
    dropZone.addEventListener(eventName, (event) => {
      event.preventDefault();
      dropZone.classList.add("is-dragging");
    });
  });
  ["dragleave", "drop"].forEach((eventName) => {
    dropZone.addEventListener(eventName, (event) => {
      event.preventDefault();
      dropZone.classList.remove("is-dragging");
    });
  });
  dropZone.addEventListener("drop", (event) => {
    const file = event.dataTransfer.files[0];
    if (file) loadFile(file);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) {
      event.preventDefault();
      if (!library.hidden) searchInput.focus();
    }
    if (event.key === "Escape" && document.activeElement === searchInput) searchInput.blur();
  });

  async function loadFile(file) {
    statusMessage.textContent = "";
    if (!file.name.toLowerCase().endsWith(".json") && file.type !== "application/json") {
      showError("Choose a JSON file to continue.");
      return;
    }

    try {
      const parsed = JSON.parse(await file.text());
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("The file must contain a JSON object.");
      }
      if (!Array.isArray(parsed.questions)) {
        throw new Error('This file does not contain a "questions" array.');
      }
      if (parsed.questions.some((question) => !question || typeof question !== "object" || Array.isArray(question))) {
        throw new Error("Every question must be a JSON object.");
      }

      dataset.questions = parsed.questions;
      dataset.source = parsed.source && typeof parsed.source === "object" ? parsed.source : null;
      dataset.fileName = file.name;
      searchInput.value = "";
      populateFilters();
      renderHeader();
      renderQuestions();
      library.hidden = false;
      library.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (error) {
      showError(error instanceof SyntaxError ? "That file isn't valid JSON. Check the file and try again." : error.message);
    }
  }

  function showError(message) {
    statusMessage.textContent = message;
  }

  function reset() {
    dataset.questions = [];
    dataset.source = null;
    dataset.fileName = "";
    searchInput.value = "";
    typeFilter.innerHTML = '<option value="">All types</option>';
    topicFilter.innerHTML = '<option value="">All topics</option>';
    questionList.replaceChildren();
    library.hidden = true;
    statusMessage.textContent = "";
  }

  function clearFilters() {
    searchInput.value = "";
    typeFilter.value = "";
    topicFilter.value = "";
    renderQuestions();
  }

  function populateFilters() {
    setFilterOptions(typeFilter, "All types", dataset.questions.map((question) => question.type));
    setFilterOptions(topicFilter, "All topics", dataset.questions.flatMap((question) => [question.topic, question.subtopic]));
  }

  function setFilterOptions(select, label, values) {
    const selected = select.value;
    const uniqueValues = [...new Set(values.filter((value) => typeof value === "string" && value.trim()))].sort((a, b) => a.localeCompare(b));
    select.replaceChildren(new Option(label, ""));
    uniqueValues.forEach((value) => select.add(new Option(humanize(value), value)));
    if (uniqueValues.includes(selected)) select.value = selected;
  }

  function renderHeader() {
    const source = dataset.source || {};
    const title = source.title || fileBaseName(dataset.fileName) || "Questions";
    document.getElementById("dataset-title").textContent = title;
    document.getElementById("dataset-meta").textContent = [
      source.subject,
      source.year,
      source.exam_body,
      source.publisher
    ].filter((value) => value !== null && value !== undefined && value !== "").join(" · ") || dataset.fileName;

    const topicCount = new Set(dataset.questions.map((question) => question.topic).filter(Boolean)).size;
    const types = new Set(dataset.questions.map((question) => question.type).filter(Boolean)).size;
    const stats = [
      [dataset.questions.length, "Questions"],
      [topicCount, "Topics"],
      [types, "Question types"]
    ];
    const statsRow = document.getElementById("stats-row");
    statsRow.replaceChildren(...stats.map(([value, label]) => {
      const card = element("div", "stat-card");
      card.append(element("span", "stat-value", value), element("span", "stat-label", label));
      return card;
    }));
  }

  function renderQuestions() {
    const term = searchInput.value.trim().toLocaleLowerCase();
    const type = typeFilter.value;
    const topic = topicFilter.value;
    const matches = dataset.questions
      .map((question, index) => ({ question, index }))
      .filter(({ question }) => {
        if (type && question.type !== type) return false;
        if (topic && question.topic !== topic && question.subtopic !== topic) return false;
        return !term || searchableText(question).includes(term);
      });

    document.getElementById("results-count").textContent = `Showing ${matches.length} of ${dataset.questions.length} questions`;
    document.getElementById("clear-filters").hidden = !term && !type && !topic;
    document.getElementById("empty-results").hidden = matches.length > 0;
    questionList.hidden = matches.length === 0;
    questionList.replaceChildren(...matches.map(({ question, index }) => renderQuestion(question, index)));
  }

  function renderQuestion(question, index) {
    const card = element("article", "question-card");
    const topline = element("div", "question-topline");
    topline.append(
      element("span", "question-number", question.number ?? index + 1),
      element("span", "question-type", humanize(question.type || "Question"))
    );

    const topicTags = element("div", "question-topics");
    [question.topic, question.subtopic, ...(Array.isArray(question.tags) ? question.tags : [])]
      .filter(Boolean)
      .slice(0, 4)
      .forEach((tag) => topicTags.append(element("span", "topic-tag", humanize(tag))));
    if (topicTags.childNodes.length) topline.append(topicTags);
    card.append(topline);

    const body = element("div", "question-body");
    const stem = element("div", "question-stem");
    appendContent(stem, question.stem || question.question || "No question text provided.");
    body.append(stem);

    if (Array.isArray(question.options) && question.options.length) {
      const options = element("div", "options-list");
      question.options.forEach((option, optionIndex) => {
        const label = typeof option === "object" && option !== null ? option.label : String.fromCharCode(65 + optionIndex);
        const content = typeof option === "object" && option !== null ? option.content : option;
        const row = element("div", `option${isCorrectOption(question, label) ? " is-correct" : ""}`);
        row.append(element("span", "option-label", label ?? String.fromCharCode(65 + optionIndex)));
        const value = element("span");
        appendContent(value, content);
        row.append(value);
        options.append(row);
      });
      body.append(options);
    }

    renderTables(body, question.tables);
    renderFigures(body, question.figures);
    if (question.correct_answer_content !== undefined && question.correct_answer_content !== null) {
      appendLabeled(body, "Correct answer", question.correct_answer_content, "answer-box");
    } else if (question.answer !== undefined && question.answer !== null) {
      appendLabeled(body, "Answer", question.answer, "answer-box");
    }
    if (question.explanation) appendLabeled(body, "Explanation", question.explanation, "question-extra");

    const detailsItems = [];
    if (Array.isArray(question.solution_steps) && question.solution_steps.length) {
      detailsItems.push(["Worked solution", (parent) => parent.append(renderSteps(question.solution_steps))]);
    }
    if (question.instruction) detailsItems.push(["Instruction", (parent) => appendDetailText(parent, question.instruction)]);
    if (question.total_marks !== undefined && question.total_marks !== null) detailsItems.push(["Marks", (parent) => appendDetailText(parent, question.total_marks)]);
    if (Array.isArray(question.parse_notes) && question.parse_notes.length) detailsItems.push(["Notes", (parent) => appendDetailText(parent, question.parse_notes.join(" · "))]);
    if (detailsItems.length) {
      const details = element("details", "question-details");
      const summary = element("summary", "", detailsItems.length === 1 ? detailsItems[0][0] : "More details");
      details.append(summary);
      detailsItems.forEach(([, render]) => render(details));
      body.append(details);
    }

    card.append(body);
    renderMath(card);
    return card;
  }

  function isCorrectOption(question, label) {
    return question.correct_option !== undefined && question.correct_option !== null &&
      String(question.correct_option).toLowerCase() === String(label).toLowerCase();
  }

  function appendLabeled(parent, label, value, className) {
    const box = element("div", className);
    box.append(element("span", "extra-label", label));
    appendContent(box, value);
    parent.append(box);
  }

  function appendDetailText(parent, value) {
    const row = element("div", "step-content");
    appendContent(row, value);
    parent.append(row);
  }

  function renderSteps(steps) {
    const container = element("div");
    steps.forEach((step, index) => {
      const row = element("div", "solution-step");
      row.append(element("span", "step-number", step.step ?? index + 1));
      const content = element("div", "step-content");
      if (step.description) {
        const description = element("p");
        appendContent(description, step.description);
        content.append(description);
      }
      if (step.working) {
        const working = element("p", "working");
        appendContent(working, step.working);
        content.append(working);
      }
      if (step.result !== undefined && step.result !== null) {
        const result = element("p");
        result.append(element("strong", "", "Result: "));
        appendContent(result, step.result);
        content.append(result);
      }
      if (step.skill && (step.skill.topic || step.skill.level)) {
        content.append(element("div", "skill-line", [step.skill.level, step.skill.topic].filter(Boolean).join(" · ")));
      }
      row.append(content);
      container.append(row);
    });
    const details = element("div");
    details.append(container);
    return details;
  }

  function renderTables(parent, tables) {
    if (!Array.isArray(tables)) return;
    tables.forEach((table) => {
      const wrapper = element("div", "question-extra");
      if (table && typeof table === "object" && Array.isArray(table.rows)) {
        if (table.title) wrapper.append(element("span", "extra-label", table.title));
        const htmlTable = element("table", "content-table");
        table.rows.forEach((row, rowIndex) => {
          const tr = element("tr");
          const values = Array.isArray(row) ? row : Object.values(row || {});
          values.forEach((value) => {
            const cell = element(rowIndex === 0 && table.headers ? "th" : "td");
            appendContent(cell, value);
            tr.append(cell);
          });
          htmlTable.append(tr);
        });
        if (Array.isArray(table.headers)) {
          const head = element("tr");
          table.headers.forEach((header) => {
            const cell = element("th");
            appendContent(cell, header);
            head.append(cell);
          });
          htmlTable.prepend(head);
        }
        wrapper.append(htmlTable);
      } else {
        appendContent(wrapper, table);
      }
      parent.append(wrapper);
    });
  }

  function renderFigures(parent, figures) {
    if (!Array.isArray(figures)) return;
    figures.forEach((figure) => {
      const block = element("div", "figure-block");
      if (figure && typeof figure === "object") {
        const title = figure.title || figure.caption || figure.description || figure.alt || "Figure";
        block.append(element("span", "extra-label", title));
        if (typeof figure.url === "string" && /^https?:\/\//i.test(figure.url)) {
          const link = element("a");
          link.href = figure.url;
          link.target = "_blank";
          link.rel = "noreferrer";
          link.textContent = "Open figure";
          block.append(link);
        } else if (figure.content) {
          appendContent(block, figure.content);
        }
      } else {
        appendContent(block, figure);
      }
      parent.append(block);
    });
  }

  function appendContent(parent, value) {
    if (value === null || value === undefined) return;
    if (typeof value !== "object") {
      parent.append(document.createTextNode(String(value)));
      return;
    }
    if (Array.isArray(value)) {
      value.forEach((item, index) => {
        if (index) parent.append(document.createTextNode(" · "));
        appendContent(parent, item);
      });
      return;
    }
    const list = element("span");
    Object.entries(value).forEach(([key, item], index) => {
      if (index) list.append(document.createTextNode(" · "));
      list.append(element("strong", "", `${humanize(key)}: `));
      appendContent(list, item);
    });
    parent.append(list);
  }

  function searchableText(question) {
    try {
      return JSON.stringify(question).toLocaleLowerCase();
    } catch {
      return "";
    }
  }

  function renderMath(container) {
    if (typeof renderMathInElement !== "function") return;
    renderMathInElement(container, {
      delimiters: [
        { left: "$$", right: "$$", display: true },
        { left: "\\[", right: "\\]", display: true },
        { left: "\\(", right: "\\)", display: false },
        { left: "$", right: "$", display: false }
      ],
      throwOnError: false,
      trust: false,
      ignoredTags: ["script", "noscript", "style", "textarea", "pre", "code"]
    });
  }

  function element(tag, className = "", text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = String(text);
    return node;
  }

  function humanize(value) {
    return String(value).replace(/[_-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
  }

  function fileBaseName(name) {
    return name.replace(/\.json$/i, "").replace(/[-_]+/g, " ");
  }
})();
