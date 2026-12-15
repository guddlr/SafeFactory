import './fieldClipboard.css'

export default function FieldClipboard({heading, title, tasks, score, maxScore, clues, clueTotal,
  briefing, reminder, round, pendingDuration, open, onToggle, onReport, onSkip}) {
  const completed = tasks.filter(task => task.done).length
  const next = tasks.find(task => !task.done)
  const toggleLabel = open ? '점검표 접기' : '점검표 펼치기'
  // 노트 어디를 눌러도 접기/펼치기. 안쪽 버튼·옵션(···)·결과 영역은 제 동작만 한다.
  const sheetClick = e => {
    if (e.target.closest('button,a,input,select,textarea,details,label,.clipboard-result')) return
    if (window.getSelection?.().toString()) return
    onToggle()
  }
  return <aside className="field-clipboard" aria-label="현장 점검표">
    <button className="clipboard-clip" aria-label={toggleLabel} title={toggleLabel} aria-expanded={open} onClick={onToggle}/>
    <div className="clipboard-sheet" title={toggleLabel} onClick={sheetClick}>
      <header>
        <small>{heading}</small>
        <h2>{title}</h2>
        <p>점수 {score}/{maxScore} · 조치 {completed}/{tasks.length} · 단서 {clues}/{clueTotal}</p>
        <progress aria-label="조치 완료" value={completed} max={tasks.length || 1}/>
      </header>
      {open && <>
        <ul className="clipboard-tasks" aria-label="해야 할 조치">
          {tasks.map(task => <li key={task.id} className={task.done ? 'finished' : task === next ? 'current' : ''}
            aria-current={task === next ? 'step' : undefined} title={task.how}>
            <span aria-hidden="true" className="clipboard-box">{task.done ? '✓' : ''}</span>
            <span>{task.done ? <del>{task.label}</del> : task.label}</span>
          </li>)}
        </ul>
        {reminder && <p className="clipboard-note">{reminder}</p>}
        <footer><kbd>Q</kbd> 도우미 · <kbd>Esc</kbd> 설정
          <details><summary aria-label="구역 안내 및 옵션" title="구역 안내 및 옵션">···</summary>
            <p>{briefing}</p>
            {!round.completedAt && <button disabled={!!round.pending} onClick={onSkip}>이 구역 포기 (0점)</button>}
          </details>
        </footer>
      </>}
      {round.message && <div role="status" className="clipboard-note">{round.message}
        {round.pending && <div className="clipboard-pending"><i key={round.log.length} style={{animationDuration:pendingDuration+'ms'}}/></div>}
      </div>}
      {round.completedAt && <div className="clipboard-result"><b>✓ 안전 조치 완료</b>
        <button onClick={onReport}>해설 보기 →</button></div>}
    </div>
  </aside>
}
