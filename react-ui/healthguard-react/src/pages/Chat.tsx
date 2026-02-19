import { useState, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  Send, 
  Mic, 
  Camera, 
  Plus,
  Bot,
  User,
  Loader2,
  Sparkles
} from 'lucide-react'
import { cn } from '@/lib/utils'

interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: Date
}

const mockMessages: Message[] = [
  {
    id: '1',
    role: 'assistant',
    content: "Hello! I'm Dr. Arjun, your AI health companion. I have access to your complete health profile, recent lab results, and lifestyle data. How can I help you today?",
    timestamp: new Date(Date.now() - 1000 * 60 * 5),
  },
  {
    id: '2',
    role: 'user',
    content: "I've been feeling tired lately. Can you check my recent blood reports?",
    timestamp: new Date(Date.now() - 1000 * 60 * 4),
  },
  {
    id: '3',
    role: 'assistant',
    content: `I've reviewed your recent reports. Here's what I found:

**Key Findings:**
- **Hemoglobin:** 11.2 g/dL (slightly low, reference: 12-16)
- **Vitamin B12:** 180 pg/mL (low, reference: 200-900)
- **Vitamin D:** 22 ng/mL (insufficient, reference: 30-100)

These deficiencies could explain your fatigue. I recommend:
1. Start B12 supplementation (consult your doctor for dosage)
2. Increase Vitamin D intake with sun exposure + supplements
3. Include iron-rich foods like spinach, lentils, and lean meats

Would you like me to suggest a detailed diet plan?`,
    timestamp: new Date(Date.now() - 1000 * 60 * 3),
  },
]

const doctorPersona = {
  name: 'Dr. Arjun',
  avatar: '👨‍⚕️',
  specialty: 'General Physician',
}

export function Chat() {
  const [messages, setMessages] = useState<Message[]>(mockMessages)
  const [input, setInput] = useState('')
  const [isTyping, setIsTyping] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages])

  const handleSend = () => {
    if (!input.trim()) return

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: input.trim(),
      timestamp: new Date(),
    }

    setMessages(prev => [...prev, userMessage])
    setInput('')
    setIsTyping(true)

    // Simulate AI response
    setTimeout(() => {
      const aiResponse: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: "I understand your concern. Based on your health profile and recent trends, I'd recommend focusing on sleep hygiene and stress management alongside the nutritional changes. Shall I add some specific recommendations to your daily checklist?",
        timestamp: new Date(),
      }
      setMessages(prev => [...prev, aiResponse])
      setIsTyping(false)
    }, 2000)
  }

  return (
    <div className="flex flex-col h-[calc(100vh-120px)] sm:h-[calc(100vh-140px)]">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center gap-3 pb-4 border-b border-gray-100"
      >
        <div className="w-12 h-12 rounded-xl gradient-primary flex items-center justify-center text-2xl">
          {doctorPersona.avatar}
        </div>
        <div className="flex-1">
          <h1 className="font-display font-semibold text-gray-900">{doctorPersona.name}</h1>
          <p className="text-xs text-gray-500">{doctorPersona.specialty}</p>
        </div>
        <div className="flex items-center gap-1 px-2 py-1 rounded-full bg-success-50">
          <span className="w-2 h-2 rounded-full bg-success-500 animate-pulse" />
          <span className="text-xs font-medium text-success-700">Online</span>
        </div>
      </motion.div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto py-4 space-y-4">
        <AnimatePresence mode="popLayout">
          {messages.map((message) => (
            <MessageBubble key={message.id} message={message} />
          ))}
        </AnimatePresence>

        {/* Typing indicator */}
        {isTyping && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-start gap-2"
          >
            <div className="w-8 h-8 rounded-lg gradient-primary flex items-center justify-center text-sm">
              {doctorPersona.avatar}
            </div>
            <div className="bg-gray-100 rounded-2xl rounded-tl-md px-4 py-3">
              <div className="flex items-center gap-1">
                <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
              </div>
            </div>
          </motion.div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Quick Actions */}
      <div className="flex gap-2 overflow-x-auto pb-3 -mx-4 px-4 scrollbar-hide">
        {['Check my vitals', 'Explain my report', 'Suggest diet tips', 'Sleep advice'].map((action) => (
          <button
            key={action}
            onClick={() => setInput(action)}
            className="shrink-0 px-3 py-1.5 rounded-full bg-white border border-gray-200 text-sm text-gray-600 hover:bg-gray-50 hover:border-primary-300 hover:text-primary-600 transition-colors"
          >
            {action}
          </button>
        ))}
      </div>

      {/* Input Area */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-end gap-2 pt-3 border-t border-gray-100"
      >
        <div className="flex gap-1">
          <button className="p-2.5 rounded-xl bg-gray-100 text-gray-500 hover:bg-gray-200 transition-colors">
            <Plus className="w-5 h-5" />
          </button>
          <button className="p-2.5 rounded-xl bg-gray-100 text-gray-500 hover:bg-gray-200 transition-colors">
            <Camera className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 relative">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                handleSend()
              }
            }}
            placeholder="Type your message..."
            rows={1}
            className="w-full px-4 py-3 rounded-2xl bg-gray-100 text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none text-sm"
          />
        </div>

        {input.trim() ? (
          <button
            onClick={handleSend}
            className="p-3 rounded-xl gradient-primary text-white shadow-lg shadow-primary-500/25 hover:shadow-xl transition-shadow"
          >
            <Send className="w-5 h-5" />
          </button>
        ) : (
          <button className="p-3 rounded-xl bg-gray-100 text-gray-500 hover:bg-gray-200 transition-colors">
            <Mic className="w-5 h-5" />
          </button>
        )}
      </motion.div>
    </div>
  )
}

interface MessageBubbleProps {
  message: Message
}

function MessageBubble({ message }: MessageBubbleProps) {
  const isUser = message.role === 'user'

  // Simple markdown-like rendering
  const renderContent = (content: string) => {
    return content.split('\n').map((line, i) => {
      // Bold text
      line = line.replace(/\*\*(.*?)\*\*/g, '<strong class="font-semibold">$1</strong>')
      
      // List items
      if (line.startsWith('- ')) {
        return (
          <li key={i} className="ml-4 text-sm" dangerouslySetInnerHTML={{ __html: line.slice(2) }} />
        )
      }
      
      // Numbered items
      if (/^\d+\.\s/.test(line)) {
        return (
          <li key={i} className="ml-4 text-sm list-decimal" dangerouslySetInnerHTML={{ __html: line.replace(/^\d+\.\s/, '') }} />
        )
      }

      return line ? (
        <p key={i} className="text-sm" dangerouslySetInnerHTML={{ __html: line }} />
      ) : (
        <br key={i} />
      )
    })
  }

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      className={cn('flex items-start gap-2', isUser && 'flex-row-reverse')}
    >
      {/* Avatar */}
      <div className={cn(
        'w-8 h-8 rounded-lg flex items-center justify-center text-sm shrink-0',
        isUser ? 'bg-accent-100' : 'gradient-primary'
      )}>
        {isUser ? <User className="w-4 h-4 text-accent-600" /> : <span>{doctorPersona.avatar}</span>}
      </div>

      {/* Bubble */}
      <div className={cn(
        'max-w-[80%] rounded-2xl px-4 py-3',
        isUser 
          ? 'bg-primary-500 text-white rounded-tr-md' 
          : 'bg-white shadow-soft border border-gray-100 rounded-tl-md'
      )}>
        <div className={cn(isUser ? 'text-white' : 'text-gray-700')}>
          {renderContent(message.content)}
        </div>
        <p className={cn(
          'text-[10px] mt-1.5',
          isUser ? 'text-primary-100' : 'text-gray-400'
        )}>
          {message.timestamp.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
        </p>
      </div>
    </motion.div>
  )
}
