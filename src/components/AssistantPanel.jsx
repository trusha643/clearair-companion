import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  Bot,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { CHAT_STARTER_PROMPTS } from '../data/guidance';

export default function AssistantPanel({
  city,
  dataMode,
  aqiLevel,
  aqiData,
  profile,
  sensitivity,
}) {
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [lastQuestion, setLastQuestion] = useState('');

  const sendQuestion = async (questionText) => {
    const trimmed = questionText.trim();
    if (!trimmed || loading) return;

    setError('');
    setLastQuestion(trimmed);
    const lastMsg = messages[messages.length - 1];
    const isRetrySameUserMsg = lastMsg?.role === 'user' && lastMsg.text === trimmed;
    const baseHistory = isRetrySameUserMsg ? messages.slice(0, -1) : messages;
    setMessages([...baseHistory, { role: 'user', text: trimmed }]);
    setInput('');
    setLoading(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: trimmed,
          history: baseHistory.slice(-8),
          context: {
            city: aqiData?.location?.name || city,
            dataMode,
            aqiLevel,
            usAqi: dataMode === 'live' ? aqiData?.current?.usAqi : null,
            epaLabel: dataMode === 'live' ? aqiData?.current?.epaLabel : null,
            pm25: dataMode === 'live' ? aqiData?.current?.pm25 : null,
            pm10: dataMode === 'live' ? aqiData?.current?.pm10 : null,
            observedAt: dataMode === 'live' ? aqiData?.current?.observedAt : null,
            sourceName: dataMode === 'live' ? aqiData?.source?.name : null,
            profile,
            sensitivity,
          },
        }),
      });

      const payload = await response.json();
      if (!response.ok || payload.status === 'error') {
        throw new Error(payload.error || 'Assistant service returned an error.');
      }

      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: payload.reply,
          provider: payload.provider,
          model: payload.model,
          fallbackReason: payload.fallbackReason,
        },
      ]);
    } catch (err) {
      setError(
        err.message ||
          'Could not reach the ClearAir assistant endpoint. Please retry in a moment.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendQuestion(input);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendQuestion(input);
    }
  };

  return (
    <section className="ask-section" id="assistant" aria-label="ClearAir AI assistant">
      <div className="ask-intro">
        <div className="eyebrow">
          <Sparkles size={14} aria-hidden="true" /> CLEARAIR CONVERSATIONAL ASSISTANT
        </div>
        <h2>Ask about your air, home, or commute</h2>
        <p>
          Responses run through a secure server-side Gemini endpoint grounded in your current
          location, household profile, and live AQI state (with transparent offline fallback if
          unavailable).
        </p>

        <div className="context-pill">
          Context: <strong>{aqiData?.location?.name || city}</strong> ·{' '}
          {dataMode === 'live' && aqiData?.current?.usAqi != null
            ? `US AQI ${aqiData.current.usAqi}`
            : `Manual (${aqiLevel})`}
          {' · '}
          {profile}
        </div>

        <div className="chips" aria-label="Starter questions">
          {CHAT_STARTER_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={loading}
              onClick={() => sendQuestion(prompt)}
            >
              {prompt}
            </button>
          ))}
        </div>
      </div>

      <div className="chat-box">
        <div className="chat-toolbar">
          <span className="chat-title">
            <Bot size={16} aria-hidden="true" /> Conversation
          </span>
          {messages.length > 0 && (
            <button
              type="button"
              className="btn-link"
              onClick={() => {
                setMessages([]);
                setError('');
              }}
            >
              <Trash2 size={13} aria-hidden="true" /> Clear
            </button>
          )}
        </div>

        <div className="chat-messages" aria-live="polite">
          {messages.length === 0 ? (
            <div className="chat-empty">
              <p>
                Ask a question below or pick a starter prompt on the left to get tailored advice for{' '}
                <strong>{aqiData?.location?.name || city}</strong>.
              </p>
            </div>
          ) : (
            messages.map((msg, idx) => (
              <div className={`chat-bubble ${msg.role}`} key={idx}>
                {msg.role === 'assistant' && (
                  <div className="provider-row">
                    <span className={`provider-badge ${msg.provider}`}>
                      {msg.provider === 'gemini'
                        ? `Powered by Gemini (${msg.model || 'server'})`
                        : msg.fallbackReason === 'missing_api_key'
                          ? 'Offline Guidance (Gemini API key not configured on server)'
                          : msg.fallbackReason === 'upstream_http_503' || msg.fallbackReason === 'upstream_http_429'
                            ? 'Offline Guidance (Gemini temporarily experiencing high demand — retry shortly)'
                            : 'Offline Guidance Fallback (Gemini temporarily unavailable)'}
                    </span>
                  </div>
                )}
                <p style={{ whiteSpace: 'pre-line' }}>{msg.text}</p>
              </div>
            ))
          )}

          {loading && (
            <div className="chat-bubble assistant loading">
              <span>Thinking with ClearAir context…</span>
            </div>
          )}
        </div>

        {error && (
          <div className="inline-alert error compact" role="alert">
            <AlertCircle size={15} aria-hidden="true" />
            <span>{error}</span>
            {lastQuestion && (
              <button
                type="button"
                className="btn-mini"
                onClick={() => sendQuestion(lastQuestion)}
              >
                Retry
              </button>
            )}
          </div>
        )}

        <form className="chat-form" onSubmit={handleSubmit}>
          <label htmlFor="assistant-question" className="sr-only">
            Ask ClearAir a question
          </label>
          <textarea
            id="assistant-question"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="e.g. Should my asthmatic child skip soccer practice today?"
            rows={2}
            maxLength={1500}
            required
          />
          <button
            className="primary"
            type="submit"
            disabled={loading || !input.trim()}
          >
            <span>{loading ? 'Sending…' : 'Ask ClearAir'}</span>
            <ArrowUpRight size={17} aria-hidden="true" />
          </button>
        </form>
      </div>
    </section>
  );
}

