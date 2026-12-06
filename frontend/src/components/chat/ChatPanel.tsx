import { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ChatMessage, User } from '../../types';
import './ChatPanel.css';

interface ChatPanelProps {
  messages: ChatMessage[];
  onSendMessage: (content: string) => void;
  currentUser: User;
  showDrawOffer: boolean;
  onAcceptDraw: () => void;
  onDeclineDraw: () => void;
}

export default function ChatPanel({
  messages,
  onSendMessage,
  currentUser,
  showDrawOffer,
  onAcceptDraw,
  onDeclineDraw,
}: ChatPanelProps) {
  const { t } = useTranslation();
  const [inputValue, setInputValue] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const [isScrolledToBottom, setIsScrolledToBottom] = useState(true);

  useEffect(() => {
    if (isScrolledToBottom) {
      scrollToBottom();
    }
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleScroll = () => {
    if (!chatContainerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = chatContainerRef.current;
    setIsScrolledToBottom(scrollHeight - scrollTop - clientHeight < 50);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (inputValue.trim()) {
      onSendMessage(inputValue.trim());
      setInputValue('');
    }
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
  };

  const getMessageTypeClass = (type: ChatMessage['messageType']) => {
    switch (type) {
      case 'SYSTEM':
        return 'system-message';
      case 'MOVE':
        return 'move-message';
      case 'DRAW_OFFER':
        return 'draw-offer-message';
      case 'RESIGN':
        return 'resign-message';
      default:
        return '';
    }
  };

  return (
    <div className="chat-panel">
      <div className="chat-header">
        <h3>{t('chat.send')}</h3>
      </div>

      <div
        className="chat-messages"
        ref={chatContainerRef}
        onScroll={handleScroll}
      >
        {messages.map((message) => (
          <div
            key={message.id}
            className={`chat-message ${getMessageTypeClass(message.messageType)} ${message.senderId === currentUser.id ? 'own' : ''}`}
          >
            {message.messageType !== 'SYSTEM' && message.messageType !== 'MOVE' && (
              <img
                src={message.senderProfileImageUrl}
                alt={message.senderNickname}
                className="message-avatar"
              />
            )}
            <div className="message-content">
              <div className="message-header">
                <span className="message-sender">
                  {message.messageType === 'SYSTEM' ? t('chat.system') : message.senderNickname}
                </span>
                <span className="message-time">{formatTime(message.createdAt)}</span>
              </div>
              <div className="message-body">
                {message.messageType === 'DRAW_OFFER' && message.senderId !== currentUser.id && (
                  <div className="draw-offer">
                    <span>{message.senderNickname}님이 무승부를 제안했습니다.</span>
                    <div className="draw-offer-actions">
                      <button className="btn btn-primary btn-sm" onClick={onAcceptDraw}>수락</button>
                      <button className="btn btn-secondary btn-sm" onClick={onDeclineDraw}>거절</button>
                    </div>
                  </div>
                )}
                {message.messageType === 'RESIGN' && (
                  <div className="resign-message">
                    {message.senderNickname}님이 기권했습니다.
                  </div>
                )}
                {message.messageType === 'MOVE' && (
                  <div className="move-message-content">
                    {message.moveData && (
                      <span className="move-notation">{message.moveData.san}</span>
                    )}
                  </div>
                )}
                {message.content && (
                  <div className="message-text">{message.content}</div>
                )}
              </div>
            </div>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      <form onSubmit={handleSubmit} className="chat-input-form">
        <input
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          placeholder={t('chat.placeholder')}
          className="chat-input"
          maxLength={500}
        />
        <button type="submit" className="btn btn-primary chat-send-btn" disabled={!inputValue.trim()}>
          {t('chat.send')}
        </button>
      </form>

      {!isScrolledToBottom && messages.length > 0 && (
        <button className="scroll-to-bottom-btn" onClick={scrollToBottom}>
          ↓ 새 메시지
        </button>
      )}
    </div>
  );
}