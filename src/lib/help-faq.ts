export const HELP_FAQ = [
  {
    id: "post-food",
    keywords: ["post", "listing", "donate", "publish", "খাবার", "পোস্ট"],
    question: "How do I post surplus food?",
    answer: "Open the donor dashboard, choose New listing, enter the food details, servings, expiry, and pickup deadline, then publish. Review AI suggestions before applying them.",
    answerBn: "ডোনার ড্যাশবোর্ডে গিয়ে New listing নির্বাচন করুন। খাবারের বিবরণ, পরিবেশনের সংখ্যা, মেয়াদ এবং সংগ্রহের শেষ সময় লিখে Publish করুন। AI-এর প্রস্তাব প্রয়োগ করার আগে যাচাই করুন।",
  },
  {
    id: "claim-food",
    keywords: ["claim", "charity", "verified", "capacity", "দাবি", "সংস্থা"],
    question: "Who can claim a listing?",
    answer: "Only an admin-verified charity with enough capacity can claim an available, unexpired listing. Claiming is atomic, so a listing can be claimed once.",
    answerBn: "শুধু অ্যাডমিন-যাচাইকৃত এবং যথেষ্ট ধারণক্ষমতাসম্পন্ন দাতব্য সংস্থা মেয়াদ না-পেরোনো খাবার দাবি করতে পারে। প্রতিটি তালিকা একবারই দাবি করা যায়।",
  },
  {
    id: "expiry",
    keywords: ["expire", "expired", "expiry", "deadline", "মেয়াদ"],
    question: "Can expired food be claimed?",
    answer: "No. Expired listings cannot be claimed. Donors should set an accurate expiry time and a pickup deadline no later than expiry.",
    answerBn: "না। মেয়াদ পেরিয়ে যাওয়া খাবার দাবি করা যায় না। ডোনারকে সঠিক মেয়াদ দিতে হবে এবং সংগ্রহের সময়সীমা মেয়াদের পরে রাখা যাবে না।",
  },
  {
    id: "pickup-code",
    keywords: ["pickup", "code", "volunteer", "handover", "পিকআপ", "কোড"],
    question: "How does the pickup code work?",
    answer: "After a volunteer is assigned, the donor sees a four-digit pickup code. Share it with the volunteer in person; the volunteer enters it to confirm handover.",
    answerBn: "স্বেচ্ছাসেবক নিয়োগের পর ডোনার ছয় অঙ্কের পিকআপ কোড দেখতে পাবেন। সরাসরি স্বেচ্ছাসেবককে কোডটি দিন; হস্তান্তর নিশ্চিত করতে স্বেচ্ছাসেবক কোডটি লিখবেন।",
  },
] as const;

export function findFaqMatch(question: string): (typeof HELP_FAQ)[number] | null {
  const normalized = question.toLocaleLowerCase();
  let best: (typeof HELP_FAQ)[number] | null = null;
  let bestScore = 0;

  for (const entry of HELP_FAQ) {
    const score = entry.keywords.reduce(
      (total, keyword) => total + (normalized.includes(keyword.toLocaleLowerCase()) ? 1 : 0),
      0,
    );
    if (score > bestScore) {
      best = entry;
      bestScore = score;
    }
  }
  return best;
}
