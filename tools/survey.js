import { B, LEFT, RIGHT, NORTH, SOUTH, heights, parks, coast } from '../src/city.js'
import { writeFileSync } from 'node:fs'
writeFileSync('tools/survey.json', JSON.stringify({ B, LEFT, RIGHT, NORTH, SOUTH, heights, parks, coast }))
