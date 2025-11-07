const path = require('path');
const express = require('express');
const http = require('http');
const WebSocket = require('ws');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

const PORT = process.env.PORT || 3000;
const MAX_PARTICIPANTS = 4;

let currentQuestion = 1;
let votes = [0, 0, 0, 0];
const voters = new Map(); // clientId -> option index (1-4)
const clients = new Map(); // ws -> { id, role }
let nextClientId = 1;

app.use(express.static(path.join(__dirname, 'public')));

function buildState(clientMeta) {
  const totalVoters = voters.size;
  return {
    type: 'state',
    question: currentQuestion,
    questionText: `Spørsmål ${currentQuestion}`,
    votes: [...votes],
    maxParticipants: MAX_PARTICIPANTS,
    totalVoters,
    allVoted: totalVoters >= MAX_PARTICIPANTS,
    yourVote: clientMeta && clientMeta.role === 'client' ? voters.get(clientMeta.id) ?? null : null
  };
}

function broadcastState() {
  for (const [ws, meta] of clients.entries()) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(buildState(meta)));
    }
  }
}

function resetVotes() {
  votes = [0, 0, 0, 0];
  voters.clear();
}

function handleVote(ws, option) {
  const meta = clients.get(ws);
  if (!meta || meta.role !== 'client') {
    return;
  }

  const voteIndex = Number(option);
  if (!Number.isInteger(voteIndex) || voteIndex < 1 || voteIndex > 4) {
    return;
  }

  const previous = voters.get(meta.id);
  if (previous === voteIndex) {
    // No change; still send state so the client sees their selection confirmed.
    ws.send(JSON.stringify(buildState(meta)));
    return;
  }

  if (!previous && voters.size >= MAX_PARTICIPANTS) {
    // Reject new voter if the room is full.
    ws.send(
      JSON.stringify({
        type: 'error',
        message: 'Maksimalt antall deltakere har allerede stemt.'
      })
    );
    return;
  }

  if (previous) {
    votes[previous - 1] = Math.max(0, votes[previous - 1] - 1);
  }

  votes[voteIndex - 1] += 1;
  voters.set(meta.id, voteIndex);
  broadcastState();
}

function handleNavigate(ws, direction) {
  const meta = clients.get(ws);
  if (!meta || meta.role !== 'server') {
    return;
  }

  if (direction === 'next') {
    currentQuestion += 1;
  } else if (direction === 'prev' && currentQuestion > 1) {
    currentQuestion -= 1;
  }

  resetVotes();
  broadcastState();
}

wss.on('connection', (ws, request) => {
  const params = new URL(request.url, `http://${request.headers.host}`);
  const role = params.searchParams.get('role') === 'server' ? 'server' : 'client';
  const id = `${role}-${nextClientId++}`;

  const meta = { id, role };
  clients.set(ws, meta);

  ws.send(JSON.stringify({ type: 'id', id }));
  ws.send(JSON.stringify(buildState(meta)));

  ws.on('message', raw => {
    let message;
    try {
      message = JSON.parse(raw.toString());
    } catch (error) {
      ws.send(JSON.stringify({ type: 'error', message: 'Ugyldig melding.' }));
      return;
    }

    if (message.type === 'vote') {
      handleVote(ws, message.option);
    } else if (message.type === 'navigate') {
      handleNavigate(ws, message.direction);
    }
  });

  ws.on('close', () => {
    const closedMeta = clients.get(ws);
    if (closedMeta && closedMeta.role === 'client') {
      const previous = voters.get(closedMeta.id);
      if (previous) {
        votes[previous - 1] = Math.max(0, votes[previous - 1] - 1);
        voters.delete(closedMeta.id);
      }
    }

    clients.delete(ws);
    broadcastState();
  });

  ws.on('error', () => {
    ws.close();
  });
});

server.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});
