import assert from 'node:assert/strict'
import { test } from 'node:test'
import { passwordStrength, signUpProblem } from '../src/lib/loginForm.ts'

test('sign-up: names the first problem, and accepts what the API accepts', () => {
  assert.match(signUpProblem('ab', 'long-enough-1', 'long-enough-1')!, /username/)
  assert.match(signUpProblem('has space', 'long-enough-1', 'long-enough-1')!, /username/)
  assert.match(signUpProblem('asha', 'too-short', 'too-short')!, /at least 10/)
  assert.match(signUpProblem('asha', 'long-enough-1', 'long-enough-2')!, /do not match/)
  assert.equal(signUpProblem('asha.k_1-x', 'long-enough-1', 'long-enough-1'), null)
})

test('strength: a password too short to be accepted is never better than weak', () => {
  assert.deepEqual(passwordStrength(''), { score: 0, label: '' })
  assert.equal(passwordStrength('aA1!').label, 'Weak')
  assert.equal(passwordStrength('aaaaaaaaaaaa').label, 'Weak')
  assert.equal(passwordStrength('aaaaaaaaaaa1').label, 'Fair')
  assert.equal(passwordStrength('aaaaaaaaaaA1').label, 'Good')
  assert.equal(passwordStrength('aaaaaaaaaA1!').label, 'Strong')
})
