(() => {
  const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const socket = new WebSocket(`${wsProtocol}//${window.location.host}/?role=client`);

  const questionTitle = document.getElementById('question-title');
  const buttons = Array.from(document.querySelectorAll('.vote-button'));
  const alertBox = document.getElementById('alert');
  const connectionStatus = document.getElementById('connection-status');

  let currentVote = null;

  function setAlert(message) {
    if (message) {
      alertBox.textContent = message;
      alertBox.classList.add('visible');
    } else {
      alertBox.textContent = '';
      alertBox.classList.remove('visible');
    }
  }

  function setConnectionStatus(message) {
    connectionStatus.textContent = message ?? '';
  }

  function highlightVote(option) {
    buttons.forEach(button => {
      button.classList.toggle('selected', Number(button.dataset.option) === option);
    });
  }

  function updateUI(state) {
    questionTitle.textContent = state.questionText;
    currentVote = state.yourVote ?? null;
    highlightVote(currentVote);

    // Allow voting even after everyone has answered in case someone needs to change.
    buttons.forEach(button => {
      button.disabled = false;
    });
  }

  function sendVote(option) {
    if (socket.readyState !== WebSocket.OPEN) {
      setAlert('Kan ikke sende stemmen. Ingen tilkobling.');
      return;
    }

    socket.send(JSON.stringify({ type: 'vote', option }));
    setAlert('');
  }

  buttons.forEach(button => {
    button.addEventListener('click', () => {
      const option = Number(button.dataset.option);
      if (!Number.isInteger(option)) {
        return;
      }
      sendVote(option);
    });
  });

  socket.addEventListener('open', () => {
    setConnectionStatus('Tilkoblet. Klar til å stemme.');
  });

  socket.addEventListener('close', () => {
    setConnectionStatus('Frakoblet. Last siden på nytt for å koble til igjen.');
  });

  socket.addEventListener('error', () => {
    setConnectionStatus('Det oppstod en tilkoblingsfeil.');
  });

  socket.addEventListener('message', event => {
    try {
      const payload = JSON.parse(event.data);
      if (payload.type === 'state') {
        updateUI(payload);
      } else if (payload.type === 'error') {
        setAlert(payload.message);
      }
    } catch (error) {
      console.error('Kunne ikke tolke meldingen', error);
    }
  });
})();
