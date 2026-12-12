const answerText = item => [
  item.answer,
  item.answerLine1,
  item.answerLine2,
  item.answerLine3,
  item.important ? `${item.important.bold} ${item.important.text}` : null,
].filter(Boolean).join(' ');

export function buildFaqPageJsonLd(items = []) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.filter(item => item.question && answerText(item)).map(item => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {'@type': 'Answer', text: answerText(item)},
    })),
  };
}
