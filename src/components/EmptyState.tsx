import React from 'react';
import { BookOpen } from 'lucide-react';

interface EmptyStateProps {
  title: string;
  description: string;
  action?: React.ReactNode;
  showIllustration?: boolean;
}

export function EmptyState({
  title,
  description,
  action,
  showIllustration = true,
}: EmptyStateProps) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-8 sm:p-10 text-center max-w-xl mx-auto">
      {showIllustration && (
        <div className="w-44 h-32 mx-auto mb-5 rounded-lg overflow-hidden border border-slate-200 bg-slate-100 flex items-center justify-center">
          <img
            src="/src/assets/images/empty_state_books_1797261997636.jpg"
            alt="Neatly stacked academic study textbooks"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
          <BookOpen className="w-8 h-8 text-slate-400 hidden only:block" />
        </div>
      )}
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
      <p className="mt-2 text-sm text-slate-600 leading-relaxed max-w-md mx-auto">
        {description}
      </p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}
