'use client';

import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { useTranslate } from 'src/locales';

// ----------------------------------------------------------------------

// Identifiant d'une vidéo YouTube : watch?v=, youtu.be/, /embed/, /shorts/, /live/ ou identifiant seul
const YOUTUBE_ID_REGEX = /^[\w-]{11}$/;

export function getYoutubeId(url) {
  const value = (url || '').trim();
  if (YOUTUBE_ID_REGEX.test(value)) return value;

  try {
    const parsed = new URL(value);
    const host = parsed.hostname.replace(/^www\.|^m\./, '');

    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/')[1];
      return YOUTUBE_ID_REGEX.test(id) ? id : null;
    }

    if (host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) {
      const fromQuery = parsed.searchParams.get('v');
      if (fromQuery && YOUTUBE_ID_REGEX.test(fromQuery)) return fromQuery;

      const [, prefix, id] = parsed.pathname.split('/');
      if (['embed', 'shorts', 'live', 'v'].includes(prefix) && YOUTUBE_ID_REGEX.test(id || '')) {
        return id;
      }
    }
  } catch {
    // URL invalide
  }

  return null;
}

// ----------------------------------------------------------------------

const MEDIA_SX = { width: 1, maxWidth: 560, borderRadius: 1 };

function ExamMediaItem({ media, index }) {
  const { t } = useTranslate('exam_session');

  const type = (media.type || 'IMAGE').toUpperCase();
  const label = media.description || t('media_alt', { index: index + 1 });

  if (type === 'AUDIO') {
    return (
      <Box sx={{ width: 1, maxWidth: 560 }}>
        <Box component="audio" controls preload="metadata" src={media.url} aria-label={label} sx={{ width: 1 }}>
          {t('media_audio_unsupported')}
        </Box>
        {media.description && (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
            {media.description}
          </Typography>
        )}
      </Box>
    );
  }

  if (type === 'VIDEO') {
    return (
      <Box
        component="video"
        controls
        preload="metadata"
        src={media.url}
        aria-label={label}
        sx={[MEDIA_SX, { maxHeight: 360, bgcolor: 'common.black' }]}
      >
        {t('media_video_unsupported')}
      </Box>
    );
  }

  if (type === 'YOUTUBE') {
    const videoId = getYoutubeId(media.url);

    if (!videoId) {
      return (
        <Typography variant="body2" color="error.main">
          {t('media_youtube_invalid')}
        </Typography>
      );
    }

    return (
      <Box sx={[MEDIA_SX, { position: 'relative', aspectRatio: '16 / 9', overflow: 'hidden' }]}>
        <Box
          component="iframe"
          src={`https://www.youtube-nocookie.com/embed/${videoId}?rel=0`}
          title={media.description || t('media_video_title', { index: index + 1 })}
          allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          sx={{ position: 'absolute', inset: 0, width: 1, height: 1, border: 0 }}
        />
      </Box>
    );
  }

  return (
    <Box
      component="img"
      src={media.url}
      alt={label}
      sx={{ maxWidth: 400, maxHeight: 300, borderRadius: 1, objectFit: 'contain' }}
    />
  );
}

// ----------------------------------------------------------------------

export function ExamMedia({ medias, sx }) {
  if (!medias?.length) return null;

  return (
    <Stack
      direction="row"
      spacing={2}
      useFlexGap
      sx={[{ mb: 2, flexWrap: 'wrap', alignItems: 'flex-start' }, ...(Array.isArray(sx) ? sx : [sx])]}
    >
      {medias.map((media, index) => (
        <ExamMediaItem key={media.id || `${media.url}-${index}`} media={media} index={index} />
      ))}
    </Stack>
  );
}
