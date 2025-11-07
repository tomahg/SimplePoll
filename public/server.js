(() => {
  const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const socket = new WebSocket(`${wsProtocol}//${window.location.host}/?role=server`);

  const questionTitle = document.getElementById('question-title');
  const voterCount = document.getElementById('voter-count');
  const optionRows = Array.from(document.querySelectorAll('.option-row'));
  const connectionStatus = document.getElementById('connection-status');
  const prevButton = document.getElementById('prev-question');
  const nextButton = document.getElementById('next-question');

  let latestState = null;

  function setConnectionStatus(message) {
    connectionStatus.textContent = message ?? '';
  }

  function updateUI(state) {
    latestState = state;
    questionTitle.textContent = state.questionText;
    voterCount.textContent = `${state.totalVoters} / ${state.maxParticipants} stemmer registrert`;
    document.body.classList.toggle('all-voted', Boolean(state.allVoted));

    optionRows.forEach(row => {
      const option = Number(row.dataset.option);
      const count = state.votes[option - 1] ?? 0;
      const bar = row.querySelector('.bar');
      const countEl = row.querySelector('.count');
      const percentage = state.maxParticipants > 0 ? (count / state.maxParticipants) * 100 : 0;

      countEl.textContent = count;
      bar.style.width = `${Math.min(100, Math.max(0, percentage))}%`;
    });

    prevButton.disabled = state.question <= 1;
  }

  function navigate(direction) {
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: 'navigate', direction }));
    }
  }

  prevButton.addEventListener('click', () => navigate('prev'));
  nextButton.addEventListener('click', () => navigate('next'));

  socket.addEventListener('open', () => {
    setConnectionStatus('Tilkoblet.');
  });

  socket.addEventListener('close', () => {
    setConnectionStatus('Frakoblet. Last siden på nytt for å koble til.');
  });

  socket.addEventListener('error', () => {
    setConnectionStatus('Det oppstod en tilkoblingsfeil.');
  });

  socket.addEventListener('message', event => {
    try {
      const payload = JSON.parse(event.data);
      if (payload.type === 'state') {
        updateUI(payload);
      }
    } catch (error) {
      console.error('Kunne ikke tolke meldingen', error);
    }
  });
})();
