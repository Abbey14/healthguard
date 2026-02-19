import { useState } from 'react'
import { motion } from 'framer-motion'
import { 
  Search,
  BookOpen,
  ExternalLink,
  Filter,
  Clock,
  FileText
} from 'lucide-react'
import { Card, Badge } from '@/components/ui'
import { cn } from '@/lib/utils'

interface ResearchArticle {
  id: string
  title: string
  authors: string
  journal: string
  year: string
  summary: string
  tags: string[]
  relevance: 'high' | 'medium' | 'low'
  url?: string
}

const mockArticles: ResearchArticle[] = [
  {
    id: '1',
    title: 'Effect of Atorvastatin on Cardiovascular Outcomes in Patients with Elevated Cholesterol',
    authors: 'Kumar R, Sharma P, et al.',
    journal: 'Journal of Cardiology',
    year: '2025',
    summary: 'Randomized controlled trial showing 25% reduction in cardiovascular events with atorvastatin therapy over 3 years.',
    tags: ['Cholesterol', 'Atorvastatin', 'Cardiovascular'],
    relevance: 'high',
  },
  {
    id: '2',
    title: 'Vitamin D Supplementation and Its Impact on Metabolic Health',
    authors: 'Singh M, Patel A, et al.',
    journal: 'Endocrine Reviews',
    year: '2024',
    summary: 'Meta-analysis of 45 studies showing significant improvement in insulin sensitivity with vitamin D supplementation.',
    tags: ['Vitamin D', 'Metabolic Health', 'Diabetes'],
    relevance: 'high',
  },
  {
    id: '3',
    title: 'Lifestyle Interventions for Prediabetes Management',
    authors: 'Gupta S, Reddy K, et al.',
    journal: 'Diabetes Care',
    year: '2025',
    summary: 'Comprehensive review of diet and exercise interventions showing 58% reduction in diabetes progression.',
    tags: ['Prediabetes', 'Lifestyle', 'Prevention'],
    relevance: 'high',
  },
  {
    id: '4',
    title: 'Omega-3 Fatty Acids and Cardiovascular Risk Reduction',
    authors: 'Williams J, Brown T, et al.',
    journal: 'Circulation',
    year: '2024',
    summary: 'Large-scale trial demonstrating reduced triglycerides and cardiovascular events with EPA/DHA supplementation.',
    tags: ['Omega-3', 'Triglycerides', 'Heart Health'],
    relevance: 'medium',
  },
  {
    id: '5',
    title: 'Mediterranean Diet and Long-term Health Outcomes',
    authors: 'Martinez R, Garcia L, et al.',
    journal: 'Nutrition Journal',
    year: '2025',
    summary: '10-year follow-up study showing reduced all-cause mortality and improved lipid profiles.',
    tags: ['Diet', 'Mediterranean', 'Longevity'],
    relevance: 'medium',
  },
]

export function Research() {
  const [searchQuery, setSearchQuery] = useState('')
  const [activeTag, setActiveTag] = useState<string>('all')

  const allTags = ['all', ...Array.from(new Set(mockArticles.flatMap(a => a.tags)))]

  const filteredArticles = mockArticles.filter(article => {
    const matchesSearch = article.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      article.tags.some(tag => tag.toLowerCase().includes(searchQuery.toLowerCase()))
    const matchesTag = activeTag === 'all' || article.tags.includes(activeTag)
    return matchesSearch && matchesTag
  })

  return (
    <div className="space-y-5">
      {/* Header */}
      <motion.header
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h1 className="font-display text-2xl font-bold text-gray-900">Research</h1>
        <p className="text-sm text-gray-500 mt-1">Curated health research for you</p>
      </motion.header>

      {/* Search */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
      >
        <Card padding="sm">
          <div className="flex items-center gap-2">
            <Search className="w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search research articles..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="flex-1 text-sm outline-none bg-transparent"
            />
          </div>
        </Card>
      </motion.div>

      {/* Tags */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="flex gap-2 overflow-x-auto pb-1"
      >
        {allTags.slice(0, 8).map((tag) => (
          <button
            key={tag}
            onClick={() => setActiveTag(tag)}
            className={cn(
              'px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap capitalize transition-all',
              activeTag === tag
                ? 'bg-primary-500 text-white'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            )}
          >
            {tag}
          </button>
        ))}
      </motion.div>

      {/* Articles */}
      <div className="space-y-3">
        {filteredArticles.map((article, index) => (
          <motion.div
            key={article.id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 + index * 0.05 }}
          >
            <Card>
              <div className="flex items-start gap-3">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-100 to-cyan-100 flex items-center justify-center flex-shrink-0">
                  <BookOpen className="w-6 h-6 text-blue-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="font-semibold text-gray-900 leading-tight">{article.title}</h4>
                    {article.relevance === 'high' && (
                      <Badge variant="primary" size="sm">Highly Relevant</Badge>
                    )}
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    {article.authors} • {article.journal} • {article.year}
                  </p>
                  <p className="text-sm text-gray-600 mt-2 line-clamp-2">{article.summary}</p>
                  <div className="flex items-center justify-between mt-3">
                    <div className="flex gap-1 flex-wrap">
                      {article.tags.slice(0, 3).map(tag => (
                        <span key={tag} className="px-2 py-0.5 rounded-md bg-gray-100 text-gray-600 text-[10px]">
                          {tag}
                        </span>
                      ))}
                    </div>
                    <button className="flex items-center gap-1 text-primary-600 text-xs font-medium">
                      Read More <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            </Card>
          </motion.div>
        ))}
      </div>
    </div>
  )
}
