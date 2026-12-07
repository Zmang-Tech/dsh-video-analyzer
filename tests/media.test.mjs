import test from 'node:test'
import assert from 'node:assert/strict'
import { parseProbeDocument, parseToolVersion, jpegDimensions } from '../lib/media.js'
import { VideoError } from '../lib/errors.js'

const document = {
  streams: [
    {
      codec_type: 'video',
      codec_name: 'h264',
      width: 1920,
      height: 1080,
      avg_frame_rate: '30000/1001',
      r_frame_rate: '30000/1001',
      duration: '120.5',
      pix_fmt: 'yuv420p',
      profile: 'High',
      disposition: { attached_pic: 0 },
      side_data_list: [{ rotation: -90 }],
      tags: { rotate: '-90' },
    },
    { codec_type: 'audio', codec_name: 'aac' },
  ],
  format: {
    duration: '120.5',
    format_name: 'mov,mp4,m4a,3gp,3g2,mj2',
    bit_rate: '2000000',
    size: '30125000',
  },
}

test('parseProbeDocument keeps rotation as display dimensions', () => {
  const facts = parseProbeDocument(document)
  assert.equal(facts.width, 1080)
  assert.equal(facts.height, 1920)
  assert.equal(facts.durationSec, 120.5)
  assert.equal(facts.fps, 29.97003)
  assert.equal(facts.hasAudio, true)
  assert.equal(facts.codec, 'h264')
  assert.equal(facts.estimatedFrames, undefined)
  assert.equal(facts.frameCount, 3611)
})

test('parseProbeDocument uses a duration tag when numeric duration is absent', () => {
  const facts = parseProbeDocument({
    streams: [{ codec_type: 'video', width: 320, height: 180, avg_frame_rate: '25/1', r_frame_rate: '50/1' }],
    format: { tags: { DURATION: '00:01:02.500' } },
  })
  assert.equal(facts.durationSec, 62.5)
  assert.equal(facts.fps, 50)
  assert.equal(facts.width, 320)
})

test('parseProbeDocument normalizes VFR at the maximum frame rate', () => {
  const facts = parseProbeDocument({
    streams: [{
      codec_type: 'video',
      width: 320,
      height: 180,
      avg_frame_rate: '24/1',
      r_frame_rate: '60/1',
      duration: '10',
    }],
    format: { duration: '10' },
  })
  assert.equal(facts.fps, 60)
  assert.equal(facts.cfrRateArg, '60/1')
  assert.equal(facts.frameCount, 600)
})

test('parseProbeDocument caps implausible frame rates at 120 fps', () => {
  const facts = parseProbeDocument({
    streams: [{ codec_type: 'video', width: 320, height: 180, avg_frame_rate: '90000/1', r_frame_rate: '90000/1', duration: '1' }],
    format: { duration: '1' },
  })
  assert.equal(facts.fps, 120)
  assert.equal(facts.cfrRateArg, '120')
})

test('parseProbeDocument rejects a file without video', () => {
  assert.throws(() => parseProbeDocument({ streams: [{ codec_type: 'audio' }], format: {} }), error => {
    assert.ok(error instanceof VideoError)
    assert.equal(error.code, 'no-video-stream')
    return true
  })
})

test('parseProbeDocument rejects unknown duration', () => {
  assert.throws(() => parseProbeDocument({ streams: [{ codec_type: 'video', width: 320, height: 180 }], format: {} }), /时长/)
})

test('parseToolVersion extracts a version from both tools', () => {
  assert.equal(parseToolVersion('ffmpeg version 6.1.1-essentials_build Copyright'), '6.1.1-essentials_build')
  assert.equal(parseToolVersion('ffprobe version 5.1.0 Copyright'), '5.1.0')
  assert.equal(parseToolVersion(''), '')
})

test('jpegDimensions reads SOF dimensions', () => {
  // Minimal JPEG header: SOI, APP0, SOF0 with 640x360, EOI.
  const bytes = Buffer.from([
    0xff, 0xd8,
    0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
    0xff, 0xc0, 0x00, 0x11, 0x08, 0x01, 0x68, 0x02, 0x80, 0x03, 0x01, 0x22, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01,
    0xff, 0xd9,
  ])
  assert.deepEqual(jpegDimensions(bytes), { width: 640, height: 360 })
  assert.deepEqual(jpegDimensions(Buffer.from([0xff, 0xd8, 0xff, 0xd9])), { width: 0, height: 0 })
})
