'use client';

import { useState, type CSSProperties, type FormEvent } from 'react';
import { ArrowUpRight, BookOpen, Check, Pencil, Plus, Trash2 } from 'lucide-react';
import { Modal, usePlanner } from './context';
import type { Book } from './library-model';
import { adjusted } from './model';
import s from './library.module.css';

const jackets = [
  '#3c6590', '#e7b54d', '#f4ebd7', '#a33560', '#9fbad1', '#26766e',
  '#60263d', '#243855', '#efe4cf', '#b7362d', '#447344', '#cc9441',
  '#292e39', '#9bbdb3', '#244634', '#ac534c', '#b9b4d9',
];

function binding(color: number) {
  return {
    '--cloth': jackets[color],
    '--ink': [1, 2, 4, 8, 13, 16].includes(color) ? '#31251e' : '#fff8e6',
  } as CSSProperties;
}

function Cover({ book, ribbon = false }: { book: Book; ribbon?: boolean }) {
  const design = book.color % 4;
  return (
    <span className={s.cover} aria-hidden="true" style={binding(book.color)}>
      <span className={s.print}>
        <span>{book.title}</span>
        <small>{book.author}</small>
      </span>
      <svg viewBox="0 0 100 78" preserveAspectRatio="none" fill="currentColor">
        {design === 0 && ['#95b5ce', '#f6d782', '#1d3659', '#4073a2', '#9fbacd'].map((fill, i) => (
          <path key={fill} d="M0 5 C34 -5 42 31 81 13 L100 5 V90 H0Z"
            transform={`translate(0 ${i * 13})`} opacity=".8" fill={fill}/>
        ))}
        {design === 1 && <path fill="#ffdf84" opacity=".62"
          d="M20 36a30 30 0 0 1 60 0ZM20 40H80L78 46H22ZM24 50H76L72 55H28ZM34 60H66Q50 70 34 60Z"/>}
        {design === 2 && (
          <g transform="rotate(6 50 38)" opacity=".8">
            <path d="M50 74Q57 40 47 6" fill="none" stroke="currentColor"/>
            {[0, 1, 2, 3].map(i => <path key={i} transform={`translate(${i} ${i * 13})`}
              d="M49 23Q28 18 29 3Q46 8 49 23M50 31Q73 26 73 10Q54 16 50 31"/> )}
          </g>
        )}
        {design === 3 && ['#e097ad', '#6d1841', '#f1a472', '#712144'].map((stroke, i) => (
          <path key={stroke} fill="none" stroke={stroke} strokeWidth="11"
            d={`M${11 + i * 10} 78V44a${39 - i * 10} ${39 - i * 10} 0 0 1 ${78 - i * 20} 0V78`}/>
        ))}
      </svg>
      {ribbon && <span className={s.ribbon} style={{ height: `${Math.max(16, 100 * book.page / book.pages)}%` }}/>}
    </span>
  );
}

function Spine({ book, index }: { book?: Book; index: number }) {
  const { open } = usePlanner();
  const color = book?.color ?? index + 6;
  const heights = [96, 89, 99, 90, 88, 93, 84, 100, 87, 90, 97, 86, 94, 85, 90];
  const style = { ...binding(color), height: heights[(color + 13) % heights.length] + '%' };
  if (!book) return <span aria-hidden className={s.spine} style={style}/>;
  return (
    <button className={s.spine} style={style} onClick={() => open('read:' + book.id)} aria-label={book.title}>
      <span className={s.spineTitle}>{book.title}</span>
      <span className={s.peek}><Cover book={book}/></span>
    </button>
  );
}

function Plant() {
  return (
    <svg className={s.plant} viewBox="0 0 100 100" aria-hidden>
      {[[-59, '#8fc97f'], [57, '#80bc72'], [-35, '#73b36a'], [32, '#98cf8a'], [-11, '#93d084'], [11, '#7dc075']].map(([angle, color]) => (
        <path key={angle} d="M50 67Q28 38 50 2Q72 38 50 67" fill={String(color)} transform={`rotate(${angle} 50 65)`}/>
      ))}
      <path d="M29 63H71L66 99H34Z" fill="#eadac3"/>
      <path d="M26 58H74V69H26Z" fill="#fff1dc"/>
    </svg>
  );
}

function Windowsill() {
  return (
    <span className={s.decor} aria-hidden>
      <span className={s.candle}/>
      <svg viewBox="0 0 90 100">
        <path d="M37 92Q83 103 74 68L69 61" stroke="#2c2734" strokeWidth="8" fill="none" strokeLinecap="round"/>
        <path fill="#302937" d="M7 99Q1 60 21 48C3 42 5 32 11 6L25 17Q31 14 40 17L51 5Q64 39 42 48Q65 70 57 99Z"/>
        <g fill="#f8db78"><circle cx="22" cy="32" r="4.6"/><circle cx="42" cy="32" r="4.6"/></g>
        <path d="M29 40H35L32 44Z" fill="#f4c9cc"/>
      </svg>
    </span>
  );
}

function BookForm({ book }: { book?: Book }) {
  const { open, close, update, today } = usePlanner();
  const [color, setColor] = useState(book?.color ?? 0);
  const [confirm, setConfirm] = useState(false);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const title = String(form.get('title')).trim();
    const author = String(form.get('author')).trim();
    if (!title) return;
    const pages = Number(form.get('pages'));
    const page = Math.min(book?.page ?? 0, pages);
    const next: Book = {
      ...book, id: book?.id ?? crypto.randomUUID(), title, author, color, page, pages, note: book?.note ?? '',
      finished: page === pages ? book?.finished ?? today : undefined,
    };
    update(d => ({ ...d, books: book ? d.books.map(b => b.id === next.id ? next : b) : [next, ...d.books] }));
    open('read:' + next.id);
  };
  return (
    <Modal title={book ? 'Edit book' : 'Add a book'} onClose={book ? () => open('read:' + book.id) : close}>
      <form onSubmit={submit} className={s.edit}>
        <label>Title<input name="title" required pattern=".*\S.*" maxLength={200} defaultValue={book?.title}/></label>
        <label>Author<input name="author" maxLength={120} defaultValue={book?.author}/></label>
        <label>Pages<input name="pages" type="number" inputMode="numeric" min={1} max={99999} required defaultValue={book?.pages}/></label>
        <fieldset>
          <legend>Cover</legend>
          <div className={s.swatches}>
            {jackets.map((cloth, index) => (
              <button type="button" key={cloth} aria-label={`Cover ${index + 1}`} aria-pressed={color === index}
                style={binding(index)} onClick={() => setColor(index)}>
                {color === index && <Check size={16}/>}
              </button>
            ))}
          </div>
        </fieldset>
        <div className={s.actions}>
          {book && <button type="button" className={s.remove} onClick={() => {
            if (!confirm) return setConfirm(true);
            update(d => ({ ...d, books: d.books.filter(b => b.id !== book.id) }));
            close();
          }}><Trash2 size={15}/>{confirm ? 'Remove book and note?' : 'Remove'}</button>}
          <button className={s.primary}>{book ? 'Save changes' : 'Add book'}</button>
        </div>
      </form>
    </Modal>
  );
}

function BookList({ goal, count }: { goal: number; count: number }) {
  const { data, update, open, today } = usePlanner();
  const [search, setSearch] = useState('');
  const books = data.books.filter(book => (book.title + ' ' + book.author).toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <Modal title="Library">
      <div className={s.actions}>
        <label className={s.goalLabel}>{count} of
          <input type="number" aria-label="Annual reading goal" inputMode="numeric" defaultValue={goal} min={1} max={999}
            onChange={e => {
              const readingGoal = e.target.valueAsNumber;
              if (readingGoal && e.target.validity.valid) update(d => ({ ...d, readingGoal }));
            }}
            onBlur={e => { e.target.value = String(goal); }}/>
          in {today.slice(0, 4)}
        </label>
        <button className={s.primary} onClick={() => open('book')}><Plus size={15}/> Add book</button>
      </div>
      {data.books.length > 5 && <input className={s.search} type="search" placeholder="Title or author" aria-label="Find a book"
        value={search} onChange={e => setSearch(e.target.value)}/>}
      <div className={s.list}>
        {books.map(book => (
          <button key={book.id} onClick={() => open('read:' + book.id)}>
            <Cover book={book}/>
            <span>{book.title}<small>{book.author}</small></span>
            <small>{book.finished ? 'Finished' : `${book.page} / ${book.pages}`}</small>
          </button>
        ))}
        {!books.length && <p>{data.books.length ? 'No matches' : 'Add your first book to the shelf.'}</p>}
      </div>
    </Modal>
  );
}

function Reader({ book }: { book: Book }) {
  const { close, open, today, update, data } = usePlanner();
  const { page, pages, finished, id } = book;
  const daily = data.habits.find(h => h.id === 'read')?.target || 20;
  const remaining = pages - page;
  const date = new Date((finished || today) + 'T12:00:00');
  if (!finished) date.setDate(date.getDate() + Math.max(0, Math.ceil(remaining / daily) - 1));
  const when = date.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  const setPage = (value: number) => update(d => {
    const current = d.books.find(b => b.id === id);
    if (!current) return d;
    const next = Math.max(0, Math.min(current.pages, Math.round(value)));
    if (current.page === next) return d;
    const session = current.session?.date === today ? current.session : { date: today, start: current.page };
    const delta = Math.max(session.start, next) - Math.max(session.start, current.page);
    const read = d.days[today]?.values.read || 0;
    return {
      ...adjusted(d, today, 'read', Math.max(0, read + delta)),
      books: d.books.map(b => b.id === id ? { ...b, session, page: next, finished: next === b.pages ? today : undefined } : b),
    };
  });
  return (
    <Modal title={book.title} className={s.reader}>
      <div className={s.spread} style={binding(book.color)}>
        <div className={s.leftPage}>
          <div className={s.stamp}>
            <BookOpen strokeWidth={1} size={46}/>
            <span>From your library</span>
            <small>{Math.round(100 * page / pages)}% read</small>
          </div>
          <label>What stayed with you?
            <textarea rows={5} placeholder="A line, a thought, a person to lend it to." maxLength={5000} value={book.note}
              onChange={e => {
                const note = e.target.value;
                update(d => ({ ...d, books: d.books.map(b => b.id === id ? { ...b, note } : b) }));
              }}/>
          </label>
        </div>
        <div className={s.rightPage}>
          <h3>{book.title}</h3>
          <p>{book.author}</p>
          <div className={s.pageNumber}><span>{page}</span> of {pages} pages</div>
          <input className={s.range} type="range" min={0} max={pages} value={page} aria-label="Current page"
            style={{ '--progress': 100 * page / pages + '%' } as CSSProperties}
            onChange={event => setPage(event.target.valueAsNumber)}/>
          <div className={s.shortcuts}>
            {[5, 10, 25].map(amount => <button key={amount} disabled={!!finished} onClick={() => setPage(page + amount)}>+{amount}</button>)}
          </div>
          <p className={s.estimate}>
            {finished ? 'Finished on ' : `${remaining} ${remaining === 1 ? 'page' : 'pages'} to go. At ${daily} a day, you finish on `}
            <b>{when}.</b>
          </p>
          <div className={s.actions}>
            <button className={s.finish} onClick={finished ? close : () => setPage(pages)}>{finished ? 'Done' : 'Mark as finished'}</button>
            <button className={s.pencil} aria-label="Edit book" onClick={() => open('edit-book:' + id)}><Pencil size={16}/></button>
          </div>
        </div>
        <span className={s.turn}><Cover book={book}/></span>
      </div>
    </Modal>
  );
}

export function Library() {
  const { data, open, today, panel } = usePlanner();
  const goal = data.readingGoal || 24;
  const year = today.slice(0, 4);
  const finished = data.books.filter(book => book.finished);
  const count = finished.filter(book => book.finished?.startsWith(year)).length;
  const current = data.books.filter(book => !book.finished).sort((a, b) => Number(b.page > 0) - Number(a.page > 0));
  const [mode, id] = panel?.split(':') ?? [];
  const selected = id && data.books.find(book => book.id === id);
  return (
    <section id="library" className={`widget wide ${s.library}`}>
      <header>
        <h2>Library</h2><span>{count} finished this year</span>
        <button aria-label="Add a book" onClick={() => open('book')}><Plus size={16}/></button>
        <button aria-label="View library" onClick={() => open('library')}><ArrowUpRight size={16}/></button>
      </header>
      <div className={s.shelves}>
        <div className={s.upper}>
          {[0, 1].map(index => {
            const book = current[index];
            return book ? (
              <button key={book.id} className={s.feature} onClick={() => open('read:' + book.id)}>
                <Cover book={book} ribbon/>
                <span className={s.caption}><span>{book.title}</span><small>Page {book.page} of {book.pages}</small></span>
              </button>
            ) : (
              <button key={index} className={s.feature} onClick={() => open('book')} aria-label="Add to shelf">
                <span className={s.blank}><Plus/></span>
              </button>
            );
          })}
          <div className={s.upNext}>
            {current.slice(2, 6).map((book, i) => <Spine key={book.id} book={book} index={i}/>)}
          </div>
          <Plant/>
        </div>
        <div className={s.board}/>
        <div className={s.lower}>
          <div className={s.read}>
            {Array.from({ length: 11 }, (_, i) => <Spine key={finished[i]?.id ?? i} index={i} book={finished[i]}/>)}
          </div>
          <button className={s.goal} onClick={() => open('library')} aria-label={`Reading goal, ${count} of ${goal} in ${year}`}>
            <span>
              <svg viewBox="0 0 60 60" fill="none" aria-hidden>
                <circle cx={30} cy={30} r={27} stroke="#ece4d4" strokeWidth={4}/>
                <circle cx={30} cy={30} r={27} stroke="#b3483a" strokeWidth={4} pathLength={100} strokeLinecap="round"
                  strokeDasharray={`${Math.min(100, count * 100 / goal)} 100`} transform="rotate(-90 30 30)"/>
              </svg>
              {count}
            </span>
            of {goal} in {year}
          </button>
          <Windowsill/>
        </div>
        <div className={s.board}/>
      </div>
      {mode === 'library' && <BookList goal={goal} count={count}/>}
      {mode === 'book' && <BookForm/>}
      {mode === 'edit-book' && selected && <BookForm book={selected}/>}
      {mode === 'read' && selected && <Reader book={selected}/>}
    </section>
  );
}
