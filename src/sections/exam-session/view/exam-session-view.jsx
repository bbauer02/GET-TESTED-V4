'use client';

import { toast } from 'sonner';
import { useRef, useMemo, useState, useEffect, useCallback } from 'react';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import Tooltip from '@mui/material/Tooltip';
import { useTheme } from '@mui/material/styles';
import Typography from '@mui/material/Typography';
import IconButton from '@mui/material/IconButton';
import CardContent from '@mui/material/CardContent';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import LinearProgress from '@mui/material/LinearProgress';

import { paths } from 'src/routes/paths';
import { useRouter } from 'src/routes/hooks';

import { useTranslate } from 'src/locales';
import axiosInstance, { endpoints } from 'src/lib/axios';

import { Iconify } from 'src/components/iconify';
import { LoadingScreen } from 'src/components/loading-screen';

import { ExamQuestionRenderer } from '../exam-question-renderer';

// ----------------------------------------------------------------------

function formatTime(totalSeconds) {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// ----------------------------------------------------------------------

// Identifiant d'une question dans l'épreuve (renvoyé par l'API)
const questionKey = (question) => question?.subjectQuestionId || question?.id;

const SAVE_RETRY_DELAY_MS = 3000;

// Le serveur accepte encore une réponse 30 s après l'échéance (ExamAccessService::GRACE_SECONDS) + marge
const SERVER_GRACE_MS = 35000;

const FINISH_TOAST_ID = 'exam-finish';

// Coupure réseau, session à renouveler ou serveur indisponible : un nouvel essai peut réussir.
// Les autres codes (règle métier, donnée refusée) donneraient toujours le même refus.
const isTransientError = (err) =>
  !err.status || [401, 408, 429].includes(err.status) || err.status >= 500;

// Ces endpoints renvoient des objets simples : en JSON-LD, API Platform les transformerait en collection
const JSON_REQUEST = { headers: { Accept: 'application/json' } };

// ----------------------------------------------------------------------

export function ExamSessionView({ enrollmentExamId }) {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useTranslate('exam_session');

  const [examData, setExamData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  // État de sauvegarde par question : 'saving' | 'saved' | 'error' (nouvel essai prévu) | 'rejected' (refusée)
  const [saveStatus, setSaveStatus] = useState({});
  const saveStatusRef = useRef({});
  const questionStartTimeRef = useRef(0);
  // Temps passé sur chaque question (visites précédentes) et temps de réponse mesuré à la dernière modification
  const timeSpentRef = useRef({});
  const responseTimeRef = useRef({});
  const answersRef = useRef({});
  const saveTimersRef = useRef({});

  // Échéance calée sur l'horloge du serveur (décalage = heure serveur - heure locale)
  const [endsAtMs, setEndsAtMs] = useState(null);
  const [timeLeft, setTimeLeft] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showFinishDialog, setShowFinishDialog] = useState(false);
  const [showGridDialog, setShowGridDialog] = useState(false);
  const finishingRef = useRef(false);

  // ------ Load exam data (démarrage ou reprise) ------

  useEffect(() => {
    let cancelled = false;

    async function loadExam() {
      try {
        const res = await axiosInstance.get(endpoints.examSession.start(enrollmentExamId), JSON_REQUEST);
        if (cancelled) return;

        const data = res.data;
        questionStartTimeRef.current = Date.now();
        setExamData(data);

        const saved = data.savedAnswers || {};
        answersRef.current = saved;
        setAnswers(saved);
        setSaveStatus(Object.fromEntries(Object.keys(saved).map((key) => [key, 'saved'])));

        if (data.endsAt) {
          const offset = new Date(data.serverNow).getTime() - Date.now();
          setEndsAtMs(new Date(data.endsAt).getTime() - offset);
        }
        setLoading(false);
      } catch (err) {
        if (!cancelled) {
          setError(err.message || t('load_error'));
          setLoading(false);
        }
      }
    }

    loadExam();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enrollmentExamId]);

  useEffect(() => {
    saveStatusRef.current = saveStatus;
  }, [saveStatus]);

  // ------ Timer (recalculé depuis l'échéance : insensible aux onglets en veille) ------

  useEffect(() => {
    if (!endsAtMs) return undefined;

    const tick = () => setTimeLeft(Math.max(0, Math.round((endsAtMs - Date.now()) / 1000)));
    tick();
    const interval = setInterval(tick, 1000);

    return () => clearInterval(interval);
  }, [endsAtMs]);

  // ------ Derived data ------

  const questions = useMemo(() => examData?.questions || [], [examData]);
  const currentQuestion = questions[currentIndex] || null;
  const currentKey = questionKey(currentQuestion);
  const totalQuestions = questions.length;
  const answeredCount = Object.keys(answers).length;
  const unsavedKeys = Object.keys(answers).filter((key) => saveStatus[key] !== 'saved');
  const hasRejected = unsavedKeys.some((key) => saveStatus[key] === 'rejected');
  const progress = totalQuestions > 0 ? ((currentIndex + 1) / totalQuestions) * 100 : 0;

  // ------ Sauvegarde d'une réponse (avec nouvel essai automatique) ------
  // Renvoie true (enregistrée), false (échec passager, nouvel essai programmé) ou 'rejected' (refus définitif)

  const saveAnswer = useCallback(
    async (key) => {
      const answerData = answersRef.current[key];
      if (!answerData) return true;

      clearTimeout(saveTimersRef.current[key]);
      setSaveStatus((prev) => ({ ...prev, [key]: 'saving' }));

      try {
        await axiosInstance.post(endpoints.examSession.answer(enrollmentExamId), {
          subjectQuestionId: key,
          givenAnswer: answerData,
          // Temps mesuré quand la réponse a été donnée (pas au moment de l'envoi)
          responseTimeMs: responseTimeRef.current[key] ?? 0,
        }, JSON_REQUEST);
        // Une modification a pu arriver pendant l'envoi : ne marquer « enregistrée » que si inchangée
        setSaveStatus((prev) => ({
          ...prev,
          [key]: answersRef.current[key] === answerData ? 'saved' : prev[key],
        }));
        return true;
      } catch (err) {
        if (!isTransientError(err)) {
          // Temps écoulé, inscription annulée, réponse invalide… : on affiche le motif réel
          setSaveStatus((prev) => ({ ...prev, [key]: 'rejected' }));
          toast.error(err.message || t('answer_rejected'), { id: 'exam-answer-rejected' });
          return 'rejected';
        }
        setSaveStatus((prev) => ({ ...prev, [key]: 'error' }));
        saveTimersRef.current[key] = setTimeout(() => saveAnswer(key), SAVE_RETRY_DELAY_MS);
        return false;
      }
    },
    [enrollmentExamId, t]
  );

  useEffect(() => () => Object.values(saveTimersRef.current).forEach(clearTimeout), []);

  // ------ Answer handler : la réponse est enregistrée dès qu'elle change ------

  const handleAnswer = useCallback(
    (answerData) => {
      if (!currentKey) return;
      responseTimeRef.current[currentKey] =
        (timeSpentRef.current[currentKey] || 0) + (Date.now() - questionStartTimeRef.current);
      answersRef.current = { ...answersRef.current, [currentKey]: answerData };
      setAnswers(answersRef.current);
      setSaveStatus((prev) => ({ ...prev, [currentKey]: 'saving' }));

      clearTimeout(saveTimersRef.current[currentKey]);
      saveTimersRef.current[currentKey] = setTimeout(() => saveAnswer(currentKey), 600);
    },
    [currentKey, saveAnswer]
  );

  // ------ Navigation ------

  const handleNavigate = useCallback(
    (newIndex) => {
      if (currentKey) {
        timeSpentRef.current[currentKey] =
          (timeSpentRef.current[currentKey] || 0) + (Date.now() - questionStartTimeRef.current);
      }
      if (currentKey && answersRef.current[currentKey] && saveStatus[currentKey] !== 'saved') {
        saveAnswer(currentKey);
      }
      setCurrentIndex(newIndex);
      questionStartTimeRef.current = Date.now();
    },
    [currentKey, saveStatus, saveAnswer]
  );

  const handlePrevious = useCallback(() => {
    if (currentIndex > 0) handleNavigate(currentIndex - 1);
  }, [currentIndex, handleNavigate]);

  const handleNext = useCallback(() => {
    if (currentIndex < totalQuestions - 1) handleNavigate(currentIndex + 1);
  }, [currentIndex, totalQuestions, handleNavigate]);

  const handleGoToQuestion = useCallback(
    (index) => {
      handleNavigate(index);
      setShowGridDialog(false);
    },
    [handleNavigate]
  );

  // ------ Finish exam ------

  // Renvoie 'done' (terminée), 'retry' (à retenter) ou 'stop' (refus définitif).
  // auto : fin du temps, les échecs passagers sont retentés par l'effet ci-dessous
  const handleFinishExam = useCallback(
    async ({ auto = false } = {}) => {
      if (finishingRef.current) return 'retry';
      finishingRef.current = true;
      setIsSubmitting(true);
      setShowFinishDialog(false);

      try {
        // Dernière tentative d'enregistrement des seules réponses pas encore enregistrées
        const pending = Object.keys(answersRef.current).filter(
          (key) => saveStatusRef.current[key] !== 'saved'
        );
        const results = await Promise.all(pending.map((key) => saveAnswer(key)));

        // Échec passager : on ne termine pas tant que la réponse peut encore être enregistrée.
        // Passé le délai de tolérance du serveur, elle serait refusée : on termine sans elle.
        const failedCount = results.filter((result) => result === false).length;
        const tooLateToSave = auto && Date.now() > endsAtMs + SERVER_GRACE_MS;
        if (failedCount > 0 && !tooLateToSave) {
          finishingRef.current = false;
          if (!auto) {
            setIsSubmitting(false);
            toast.error(t('finish_blocked_unsaved', { count: failedCount }));
          }
          return 'retry';
        }

        const { data: result } = await axiosInstance.post(
          endpoints.examSession.finish(enrollmentExamId),
          {},
          JSON_REQUEST
        );

        // Détail par compétence affiché sur la page de résultats (non stocké côté API)
        try {
          sessionStorage.setItem(`exam_result_${enrollmentExamId}`, JSON.stringify(result));
        } catch {
          // stockage indisponible : la page de résultats affichera la note seule
        }

        toast.success(t('finish_success'), { id: FINISH_TOAST_ID });
        router.push(paths.dashboard.examSession.results(enrollmentExamId));
        return 'done';
      } catch (err) {
        // Remise déjà prise en compte (réponse du serveur perdue, ou autre onglet)
        if (err.status === 409 && /est terminée/i.test(err.detail || '')) {
          toast.success(t('finish_success'), { id: FINISH_TOAST_ID });
          router.push(paths.dashboard.examSession.results(enrollmentExamId));
          return 'done';
        }

        finishingRef.current = false;
        if (auto && isTransientError(err)) return 'retry';

        setIsSubmitting(false);
        toast.error(err.message || t('finish_error'), { id: FINISH_TOAST_ID });
        return 'stop';
      }
    },
    [endsAtMs, enrollmentExamId, saveAnswer, router, t]
  );

  const finishExamRef = useRef(handleFinishExam);
  useEffect(() => {
    finishExamRef.current = handleFinishExam;
  }, [handleFinishExam]);

  // Soumission automatique à la fin du temps, retentée jusqu'à ce que le serveur l'ait reçue
  const isTimeUp = timeLeft === 0 && !!examData;
  useEffect(() => {
    if (!isTimeUp) return undefined;

    let cancelled = false;
    let timer;

    const attempt = async () => {
      const outcome = await finishExamRef.current({ auto: true });
      if (outcome === 'retry' && !cancelled) {
        toast.loading(t('time_up_retry'), { id: FINISH_TOAST_ID });
        timer = setTimeout(attempt, SAVE_RETRY_DELAY_MS);
      }
    };

    toast.info(t('time_up'));
    attempt();

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTimeUp]);

  // ------ Loading / Error states ------

  if (loading) {
    return <LoadingScreen />;
  }

  if (error) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', gap: 2, p: 3 }}>
        <Iconify icon="solar:danger-triangle-bold" width={64} sx={{ color: 'error.main' }} />
        <Typography variant="h5">{t('error_title')}</Typography>
        <Typography variant="body1" color="text.secondary" sx={{ textAlign: 'center', maxWidth: 400 }}>
          {error}
        </Typography>
        <Button variant="contained" onClick={() => router.push(paths.dashboard.root)}>
          {t('back_dashboard')}
        </Button>
      </Box>
    );
  }

  if (!currentQuestion) {
    return (
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
        <Typography>{t('no_question')}</Typography>
      </Box>
    );
  }

  // ------ Render ------

  const timerColor = timeLeft !== null && timeLeft < 60 ? 'error.main' : timeLeft !== null && timeLeft < 300 ? 'warning.main' : 'text.primary';

  const renderHeader = (
    <Box
      sx={{
        px: 3,
        py: 1.5,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderBottom: `1px solid ${theme.vars.palette.divider}`,
        bgcolor: 'background.paper',
        position: 'sticky',
        top: 0,
        zIndex: 10,
      }}
    >
      <Stack direction="row" alignItems="center" spacing={2}>
        <Iconify icon="solar:document-text-bold" width={28} sx={{ color: 'primary.main' }} />
        <Box>
          <Typography variant="subtitle1" noWrap>
            {examData?.examName || t('exam_fallback')}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {examData?.assessmentName || ''}
          </Typography>
        </Box>
      </Stack>

      <Stack direction="row" alignItems="center" spacing={2}>
        {timeLeft !== null && (
          <Stack direction="row" alignItems="center" spacing={0.5}>
            <Iconify icon="solar:clock-circle-bold" width={20} sx={{ color: timerColor }} />
            <Typography variant="subtitle2" sx={{ color: timerColor, fontVariantNumeric: 'tabular-nums' }}>
              {formatTime(timeLeft)}
            </Typography>
          </Stack>
        )}

        <Tooltip
          title={
            (hasRejected && t('rejected_tooltip')) ||
            (unsavedKeys.length ? t('unsaved_tooltip') : t('saved_tooltip'))
          }
        >
          <Chip
            size="small"
            variant="soft"
            color={hasRejected || unsavedKeys.some((key) => saveStatus[key] === 'error') ? 'error' : unsavedKeys.length ? 'warning' : 'success'}
            icon={<Iconify icon={unsavedKeys.length ? 'solar:cloud-upload-bold' : 'solar:cloud-check-bold'} />}
            label={unsavedKeys.length ? t('unsaved_count', { count: unsavedKeys.length }) : t('saved')}
          />
        </Tooltip>

        <Chip
          label={t('answered_count', { answered: answeredCount, total: totalQuestions })}
          size="small"
          color={answeredCount === totalQuestions ? 'success' : 'default'}
          variant="outlined"
        />

        <Tooltip title={t('grid_title')}>
          <IconButton aria-label={t('grid_title')} onClick={() => setShowGridDialog(true)}>
            <Iconify icon="solar:widget-5-bold" width={22} />
          </IconButton>
        </Tooltip>

        <Button
          variant="contained"
          color="error"
          size="small"
          onClick={() => setShowFinishDialog(true)}
          disabled={isSubmitting}
          startIcon={<Iconify icon="solar:check-circle-bold" />}
        >
          {t('finish')}
        </Button>
      </Stack>
    </Box>
  );

  const renderProgress = (
    <Box sx={{ px: 3, py: 1 }}>
      <Stack direction="row" justifyContent="space-between" sx={{ mb: 0.5 }}>
        <Typography variant="caption" color="text.secondary">
          {t('question_progress', { current: currentIndex + 1, total: totalQuestions })}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {Math.round(progress)}%
        </Typography>
      </Stack>
      <LinearProgress variant="determinate" value={progress} sx={{ height: 6, borderRadius: 3 }} />
    </Box>
  );

  const renderQuestion = (
    <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'auto', px: 3, py: 2 }}>
      <Card sx={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        <CardContent sx={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
          <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 2 }}>
            <Chip
              label={t('question_short', { number: currentIndex + 1 })}
              color="primary"
              size="small"
            />
            {!!currentQuestion.points && (
              <Chip
                label={t('points', { count: currentQuestion.points })}
                variant="outlined"
                size="small"
              />
            )}

          </Stack>

          <ExamQuestionRenderer
            question={currentQuestion}
            answer={answers[currentKey] || null}
            onAnswer={handleAnswer}
          />
        </CardContent>
      </Card>
    </Box>
  );

  const renderNavigation = (
    <Box
      sx={{
        px: 3,
        py: 2,
        display: 'flex',
        justifyContent: 'space-between',
        borderTop: `1px solid ${theme.vars.palette.divider}`,
        bgcolor: 'background.paper',
      }}
    >
      <Button
        variant="outlined"
        startIcon={<Iconify icon="solar:arrow-left-line-duotone" />}
        onClick={handlePrevious}
        disabled={currentIndex === 0 || isSubmitting}
      >
        {t('previous')}
      </Button>

      <Button
        variant="outlined"
        onClick={() => setShowGridDialog(true)}
      >
        {currentIndex + 1} / {totalQuestions}
      </Button>

      {/* Dernière question : « Terminer » ouvre la confirmation de fin d'épreuve */}
      {currentIndex === totalQuestions - 1 ? (
        <Button
          variant="contained"
          color="error"
          endIcon={<Iconify icon="solar:check-circle-bold" />}
          onClick={() => setShowFinishDialog(true)}
          disabled={isSubmitting}
        >
          {t('finish')}
        </Button>
      ) : (
        <Button
          variant="contained"
          endIcon={<Iconify icon="solar:arrow-right-line-duotone" />}
          onClick={handleNext}
          disabled={isSubmitting}
        >
          {t('next')}
        </Button>
      )}
    </Box>
  );

  const renderFinishDialog = (
    <Dialog open={showFinishDialog} onClose={() => setShowFinishDialog(false)} maxWidth="xs" fullWidth>
      <DialogTitle>{t('finish_dialog_title')}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" sx={{ mb: 1 }}>
          {t('finish_dialog_answered', { answered: answeredCount, total: totalQuestions })}
        </Typography>
        {answeredCount < totalQuestions && (
          <Typography variant="body2" color="warning.main">
            {t('finish_dialog_unanswered', { count: totalQuestions - answeredCount })}
          </Typography>
        )}
        {unsavedKeys.length > 0 && (
          <Typography variant="body2" color="error.main" sx={{ mt: 1 }}>
            {t('finish_dialog_unsaved', { count: unsavedKeys.length })}
          </Typography>
        )}
        <Typography variant="body2" sx={{ mt: 1 }}>
          {t('finish_dialog_irreversible')}
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setShowFinishDialog(false)} color="inherit">
          {t('cancel')}
        </Button>
        <Button onClick={() => handleFinishExam()} variant="contained" color="error" disabled={isSubmitting}>
          {t('confirm')}
        </Button>
      </DialogActions>
    </Dialog>
  );

  const renderGridDialog = (
    <Dialog open={showGridDialog} onClose={() => setShowGridDialog(false)} maxWidth="sm" fullWidth>
      <DialogTitle>{t('grid_title')}</DialogTitle>
      <DialogContent>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(48px, 1fr))',
            gap: 1,
            pt: 1,
          }}
        >
          {questions.map((q, index) => {
            const isAnswered = !!answers[questionKey(q)];
            const isCurrent = index === currentIndex;

            let bgcolor = 'grey.200';
            let color = 'text.secondary';

            if (isCurrent) {
              bgcolor = 'primary.main';
              color = 'primary.contrastText';
            } else if (isAnswered) {
              bgcolor = 'success.main';
              color = 'success.contrastText';
            }

            return (
              <Button
                key={questionKey(q)}
                variant="contained"
                size="small"
                onClick={() => handleGoToQuestion(index)}
                sx={{
                  minWidth: 0,
                  width: 48,
                  height: 48,
                  bgcolor,
                  color,
                  fontWeight: 'bold',
                  '&:hover': {
                    bgcolor: isCurrent ? 'primary.dark' : isAnswered ? 'success.dark' : 'grey.400',
                  },
                }}
              >
                {index + 1}
              </Button>
            );
          })}
        </Box>

        <Stack direction="row" spacing={2} sx={{ mt: 2, justifyContent: 'center' }}>
          <Stack direction="row" alignItems="center" spacing={0.5}>
            <Box sx={{ width: 12, height: 12, borderRadius: '50%', bgcolor: 'primary.main' }} />
            <Typography variant="caption">{t('grid_current')}</Typography>
          </Stack>
          <Stack direction="row" alignItems="center" spacing={0.5}>
            <Box sx={{ width: 12, height: 12, borderRadius: '50%', bgcolor: 'success.main' }} />
            <Typography variant="caption">{t('grid_answered')}</Typography>
          </Stack>
          <Stack direction="row" alignItems="center" spacing={0.5}>
            <Box sx={{ width: 12, height: 12, borderRadius: '50%', bgcolor: 'grey.300' }} />
            <Typography variant="caption">{t('grid_unanswered')}</Typography>
          </Stack>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setShowGridDialog(false)}>{t('close')}</Button>
      </DialogActions>
    </Dialog>
  );

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', bgcolor: 'background.default' }}>
      {renderHeader}
      {renderProgress}
      {renderQuestion}
      {renderNavigation}
      {renderFinishDialog}
      {renderGridDialog}
    </Box>
  );
}
