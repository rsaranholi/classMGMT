const STORAGE_KEY = 'classhub_dados_v1';

// Estado inicial de exemplo (sem dados reais)
const defaultState = {
  tema: 'light',
  turmaAtivaId: 'colegio-a-9a',
  turmas: [
    {
      id: 'colegio-a-9a',
      nome: 'Colégio A / 9º Ano A',
      pauta: [
        { id: 1, texto: 'Chamada e avisos iniciais', done: false },
        { id: 2, texto: 'Revisão do conteúdo no quadro', done: false },
        { id: 3, texto: 'Atividade em grupo (15 min)', done: false }
      ],
      kanban: {
        todo: [{ id: 101, texto: 'Grupo 1 — Entrega do resumo' }],
        doing: [{ id: 102, texto: 'Grupo 2 — Pesquisa em sala' }],
        done: []
      },
      alunos: [
        { id: 1, nome: 'Aluno Exemplo 1', presente: true, obs: 'Ótima participação' },
        { id: 2, nome: 'Aluno Exemplo 2', presente: true, obs: 'Reforçar frações' }
      ],
      sorteadosIds: [],
      commits: [
        { id: 1, data: new Date().toLocaleDateString('pt-BR'), msg: 'feat: repositório da turma criado' }
      ]
    }
  ]
};

let state = carregarEstado();
let timerSeconds = 15 * 60;
let timerInterval = null;

function carregarEstado() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) { console.warn('Erro ao ler localStorage', e); }
  return structuredClone(defaultState);
}

function salvarEstado() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  const el = document.getElementById('statusSave');
  if (el) el.textContent = `Salvo às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
}

function normalizarTurma(turma) {
  turma.pauta = Array.isArray(turma.pauta) ? turma.pauta : [];
  turma.alunos = Array.isArray(turma.alunos) ? turma.alunos : [];
  turma.sorteadosIds = Array.isArray(turma.sorteadosIds) ? turma.sorteadosIds : [];
  turma.commits = Array.isArray(turma.commits) ? turma.commits : [];
  turma.kanban = turma.kanban && typeof turma.kanban === 'object' ? turma.kanban : {};
  turma.kanban.todo = Array.isArray(turma.kanban.todo) ? turma.kanban.todo : [];
  turma.kanban.doing = Array.isArray(turma.kanban.doing) ? turma.kanban.doing : [];
  turma.kanban.done = Array.isArray(turma.kanban.done) ? turma.kanban.done : [];
  return turma;
}

function getTurma() {
  const turma = state.turmas.find(t => t.id === state.turmaAtivaId) || state.turmas[0];
  return normalizarTurma(turma);
}

// Renderização geral
function render() {
  document.body.dataset.theme = state.tema;

  // Select de turmas
  const sel = document.getElementById('turmaSelect');
  sel.innerHTML = '';
  state.turmas.forEach(t => {
    const opt = document.createElement('option');
    opt.value = t.id;
    opt.textContent = t.nome;
    if (t.id === state.turmaAtivaId) opt.selected = true;
    sel.appendChild(opt);
  });

  const turma = getTurma();
  document.getElementById('countAlunos').textContent = turma.alunos.length;

  renderPauta(turma);
  renderKanban(turma);
  renderAlunos(turma);
  renderCommits(turma);
  atualizarMetaSorteio(turma);
  updateTimerDisplay();
}

function renderPauta(turma) {
  const list = document.getElementById('pautaList');
  list.innerHTML = '';
  turma.pauta.forEach(item => {
    const div = document.createElement('div');
    div.className = `pauta-item ${item.done ? 'done' : ''}`;
    div.innerHTML = `
      <label>
        <input type="checkbox" ${item.done ? 'checked' : ''} />
        <span>${escapeHtml(item.texto)}</span>
      </label>
      <button class="btn btn-sm btn-danger" title="Remover">✕</button>
    `;
    div.querySelector('input').onchange = (e) => {
      item.done = e.target.checked;
      salvarEstado();
      renderPauta(turma);
    };
    div.querySelector('button').onclick = () => {
      turma.pauta = turma.pauta.filter(p => p.id !== item.id);
      salvarEstado();
      renderPauta(turma);
    };
    list.appendChild(div);
  });
}

function renderKanban(turma) {
  ['todo', 'doing', 'done'].forEach(col => {
    const el = document.getElementById(`col-${col}`);
    el.innerHTML = '';
    (turma.kanban[col] || []).forEach(card => {
      const div = document.createElement('div');
      div.className = 'kanban-card';
      div.innerHTML = `
        <div>${escapeHtml(card.texto)}</div>
        <div class="kanban-actions">
          ${col !== 'todo' ? `<button class="btn btn-sm" data-move="prev">←</button>` : '<span></span>'}
          <button class="btn btn-sm btn-danger" data-del="1">✕</button>
          ${col !== 'done' ? `<button class="btn btn-sm" data-move="next">→</button>` : '<span></span>'}
        </div>
      `;
      const prevBtn = div.querySelector('[data-move="prev"]');
      const nextBtn = div.querySelector('[data-move="next"]');
      const delBtn = div.querySelector('[data-del]');
      if (prevBtn) prevBtn.onclick = () => moverKanban(turma, card.id, col, col === 'doing' ? 'todo' : 'doing');
      if (nextBtn) nextBtn.onclick = () => moverKanban(turma, card.id, col, col === 'todo' ? 'doing' : 'done');
      delBtn.onclick = () => {
        turma.kanban[col] = turma.kanban[col].filter(c => c.id !== card.id);
        salvarEstado();
        renderKanban(turma);
      };
      el.appendChild(div);
    });
  });
}

function moverKanban(turma, id, de, para) {
  const item = turma.kanban[de].find(c => c.id === id);
  if (!item) return;
  turma.kanban[de] = turma.kanban[de].filter(c => c.id !== id);
  turma.kanban[para].push(item);
  salvarEstado();
  renderKanban(turma);
}

function renderAlunos(turma) {
  const list = document.getElementById('alunosList');
  list.innerHTML = '';
  turma.alunos.forEach(aluno => {
    const div = document.createElement('div');
    div.className = 'aluno-row';
    div.innerHTML = `
      <div class="aluno-info">
        <strong>${escapeHtml(aluno.nome)}</strong>
        ${aluno.obs ? `<div class="aluno-obs private-data">${escapeHtml(aluno.obs)}</div>` : ''}
      </div>
      <div style="display:flex; gap:8px; align-items:center;">
        <button class="btn btn-sm ${aluno.presente ? 'btn-primary' : ''}" data-presenca="1">
          ${aluno.presente ? 'Presente' : 'Falta'}
        </button>
        <button class="btn btn-sm btn-danger" data-del="1">✕</button>
      </div>
    `;
    div.querySelector('[data-presenca]').onclick = () => {
      aluno.presente = !aluno.presente;
      salvarEstado();
      renderAlunos(turma);
    };
    div.querySelector('[data-del]').onclick = () => {
      turma.alunos = turma.alunos.filter(a => a.id !== aluno.id);
      salvarEstado();
      render();
    };
    list.appendChild(div);
  });
}

function renderCommits(turma) {
  const list = document.getElementById('commitsList');
  list.innerHTML = '';
  [...turma.commits].reverse().forEach(c => {
    const div = document.createElement('div');
    div.className = 'commit-item';
    div.innerHTML = `
      <div>
        <div><strong>${escapeHtml(c.msg)}</strong></div>
        <div class="commit-date">${escapeHtml(c.data)}</div>
      </div>
      <button class="btn btn-sm btn-danger">✕</button>
    `;
    div.querySelector('button').onclick = () => {
      turma.commits = turma.commits.filter(item => item.id !== c.id);
      salvarEstado();
      renderCommits(turma);
    };
    list.appendChild(div);
  });
}

function updateTimerDisplay() {
  const m = String(Math.floor(timerSeconds / 60)).padStart(2, '0');
  const s = String(timerSeconds % 60).padStart(2, '0');
  document.getElementById('timerDisplay').textContent = `${m}:${s}`;
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
}

// Eventos
document.getElementById('turmaSelect').onchange = (e) => {
  state.turmaAtivaId = e.target.value;
  salvarEstado();
  render();
};

document.getElementById('btnNovaTurma').onclick = () => {
  const nome = prompt('Nome da nova turma (ex: Colégio B / 1º EM B):');
  if (!nome || !nome.trim()) return;
  const id = 'turma-' + Date.now();
  state.turmas.push({
    id,
    nome: nome.trim(),
    pauta: [],
    kanban: { todo: [], doing: [], done: [] },
    alunos: [],
    sorteadosIds: [],
    commits: [{ id: Date.now(), data: new Date().toLocaleDateString('pt-BR'), msg: 'feat: turma criada' }]
  });
  state.turmaAtivaId = id;
  salvarEstado();
  render();
};

document.getElementById('btnPrivacidade').onclick = () => {
  document.body.classList.toggle('privacy-mode');
};

document.getElementById('btnTema').onclick = () => {
  state.tema = state.tema === 'light' ? 'dark' : 'light';
  salvarEstado();
  render();
};

// Abas
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
  };
});

// Pauta
document.getElementById('btnAddPauta').onclick = () => {
  const form = document.getElementById('formPauta');
  form.style.display = form.style.display === 'none' ? 'flex' : 'none';
};
document.getElementById('btnSalvarPauta').onclick = () => {
  const input = document.getElementById('inputPauta');
  if (!input.value.trim()) return;
  getTurma().pauta.push({ id: Date.now(), texto: input.value.trim(), done: false });
  input.value = '';
  salvarEstado();
  renderPauta(getTurma());
};

// Kanban
document.getElementById('btnAddKanban').onclick = () => {
  const input = document.getElementById('inputKanban');
  if (!input.value.trim()) return;
  getTurma().kanban.todo.push({ id: Date.now(), texto: input.value.trim() });
  input.value = '';
  salvarEstado();
  renderKanban(getTurma());
};

// Alunos
document.getElementById('btnAddAluno').onclick = () => {
  const form = document.getElementById('formAluno');
  form.style.display = form.style.display === 'none' ? 'flex' : 'none';
};
document.getElementById('btnSalvarAluno').onclick = () => {
  const nome = document.getElementById('inputAlunoNome');
  const obs = document.getElementById('inputAlunoObs');
  if (!nome.value.trim()) return;
  getTurma().alunos.push({ id: Date.now(), nome: nome.value.trim(), presente: true, obs: obs.value.trim() });
  nome.value = '';
  obs.value = '';
  salvarEstado();
  render();
};

// Commits
document.getElementById('btnAddCommit').onclick = () => {
  const input = document.getElementById('inputCommit');
  if (!input.value.trim()) return;
  getTurma().commits.push({
    id: Date.now(),
    data: new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }),
    msg: input.value.trim()
  });
  input.value = '';
  salvarEstado();
  renderCommits(getTurma());
};

// Timer
document.querySelectorAll('.timer-presets button').forEach(btn => {
  btn.onclick = () => {
    clearInterval(timerInterval);
    timerInterval = null;
    document.getElementById('btnTimerToggle').textContent = 'Iniciar';
    timerSeconds = Number(btn.dataset.min) * 60;
    updateTimerDisplay();
  };
});
document.getElementById('btnTimerToggle').onclick = (e) => {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
    e.target.textContent = 'Iniciar';
  } else {
    e.target.textContent = 'Pausar';
    timerInterval = setInterval(() => {
      if (timerSeconds > 0) {
        timerSeconds--;
        updateTimerDisplay();
      } else {
        clearInterval(timerInterval);
        timerInterval = null;
        e.target.textContent = 'Iniciar';
      }
    }, 1000);
  }
};
document.getElementById('btnTimerReset').onclick = () => {
  clearInterval(timerInterval);
  timerInterval = null;
  document.getElementById('btnTimerToggle').textContent = 'Iniciar';
  timerSeconds = 15 * 60;
  updateTimerDisplay();
};

// Sorteador
let sorteando = false;
let sorteioTimeout = null;

function atualizarMetaSorteio(turma = getTurma()) {
  const metaEl = document.getElementById('sorteioMeta');
  if (!metaEl) return;
  const presentes = turma.alunos.filter(a => a.presente);
  const restantes = presentes.filter(a => !turma.sorteadosIds.includes(a.id)).length;
  metaEl.textContent = presentes.length
    ? `${restantes} de ${presentes.length} presentes disponíveis`
    : 'Nenhum aluno presente cadastrado';
}

document.getElementById('btnSortear').onclick = () => {
  if (sorteando) return;

  const turma = getTurma();
  const disponiveis = turma.alunos.filter(a => a.presente && !turma.sorteadosIds.includes(a.id));
  const resultEl = document.getElementById('sorteioResult');
  const btnSortear = document.getElementById('btnSortear');

  if (disponiveis.length === 0) {
    resultEl.classList.remove('spinning', 'winner');
    resultEl.textContent = 'Todos já foram sorteados!';
    atualizarMetaSorteio(turma);
    return;
  }

  const escolhido = disponiveis[Math.floor(Math.random() * disponiveis.length)];
  const poolVisual = turma.alunos.filter(a => a.presente);

  sorteando = true;
  btnSortear.disabled = true;
  resultEl.classList.remove('winner');
  resultEl.classList.add('spinning');

  const duracaoTotal = 1800; // ms
  const inicio = performance.now();
  let ultimoIndex = -1;

  function passo(agora) {
    const progresso = Math.min((agora - inicio) / duracaoTotal, 1);

    // Curva de desaceleração: começa rápido e vai espaçando as trocas
    const intervalo = 45 + Math.pow(progresso, 2.4) * 320;

    if (progresso < 1) {
      let idx = Math.floor(Math.random() * poolVisual.length);
      if (poolVisual.length > 1 && idx === ultimoIndex) {
        idx = (idx + 1) % poolVisual.length;
      }
      ultimoIndex = idx;
      resultEl.textContent = poolVisual[idx].nome;

      sorteioTimeout = setTimeout(() => requestAnimationFrame(passo), intervalo);
    } else {
      turma.sorteadosIds.push(escolhido.id);
      salvarEstado();

      resultEl.classList.remove('spinning');
      resultEl.classList.add('winner');
      resultEl.textContent = escolhido.nome;
      atualizarMetaSorteio(turma);

      sorteando = false;
      btnSortear.disabled = false;
    }
  }

  requestAnimationFrame(passo);
};

document.getElementById('btnResetSorteio').onclick = () => {
  if (sorteando) {
    clearTimeout(sorteioTimeout);
    sorteando = false;
    document.getElementById('btnSortear').disabled = false;
  }
  const turma = getTurma();
  turma.sorteadosIds = [];
  const resultEl = document.getElementById('sorteioResult');
  resultEl.classList.remove('spinning', 'winner');
  resultEl.textContent = 'Clique para sortear';
  salvarEstado();
  atualizarMetaSorteio(turma);
};

// Backup JSON (Exportar para OneDrive / Arquivos)
document.getElementById('btnExportar').onclick = () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dataStr = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `classhub-backup-${dataStr}.json`;
  a.click();
  URL.revokeObjectURL(url);
};

// Restaurar JSON (Importar do OneDrive / Arquivos)
document.getElementById('inputImportar').onchange = (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (evt) => {
    try {
      const dados = JSON.parse(evt.target.result);
      if (dados && Array.isArray(dados.turmas)) {
        state = dados;
        salvarEstado();
        render();
        alert('Backup restaurado com sucesso!');
      } else {
        alert('Arquivo JSON inválido.');
      }
    } catch {
      alert('Não foi possível ler o arquivo JSON.');
    }
  };
  reader.readAsText(file);
  e.target.value = '';
};

render();
