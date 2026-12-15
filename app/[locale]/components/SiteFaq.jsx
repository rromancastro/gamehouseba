import {getFaqGroups, getPageFaq} from '@/app/lib/siteFaq';
import {FaqAnswer} from './FaqAnswer';
import {FaqSchema} from './FaqSchema';
import styles from './siteFaq.module.scss';
import AnimatedSiteFaqItem from './AnimatedSiteFaqItem';

export function SiteFaq({locale, page}) {
  const english = locale === 'en';
  const groups = page
    ? [{title: english ? 'Frequently asked questions' : 'Preguntas frecuentes', items: getPageFaq(locale, page)}]
    : getFaqGroups(locale).map(group => ({
      ...group,
      items: group.items
        .filter(item => item.id !== 'birthday-booking' && item.id !== 'late')
        .map(item => item.id === 'birthday-age' ? {
          ...item,
          answer: english
            ? 'Children’s birthday parties start at age 10. Packages are also available for teenagers and adults.'
            : 'Para chicos, los cumpleaños son desde 10 años. También hay packs para adolescentes y adultos.',
        } : item),
    }));

  return <section className={styles.faq} aria-label={english ? 'Frequently asked questions' : 'Preguntas frecuentes'}>
    <FaqSchema items={groups.flatMap(group => group.items)} />
    {groups.map(group => <div className={styles.group} key={group.title}>
      <h2>{group.title}</h2>
      {group.items.map(item => page === 'birthdays' ? <AnimatedSiteFaqItem key={item.id} question={item.question}>
        <FaqAnswer item={item} locale={locale} showHoursTable />
      </AnimatedSiteFaqItem> : <details className={styles.item} key={item.id}>
        <summary><h3>{item.question}</h3></summary>
        <div className={styles.answer}><FaqAnswer item={item} locale={locale} showHoursTable /></div>
      </details>)}
    </div>)}
  </section>;
}
