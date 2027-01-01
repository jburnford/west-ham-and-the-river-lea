#!/usr/bin/env python3
"""The little stories: one event or person at one place, told in a few sentences, each cut from a card of a longer story.
Small dots in the landscape open them (docs/world/little.js). Words are here; sources come from the card they were cut from.

    python3 scripts/build_little_stories.py          write docs/world/little.json
    python3 scripts/build_little_stories.py --check  fail if it is out of date

`at` is x, z in scene metres and the height of the dot. `side` is the compass bearing the visitor looks from (0 = north of it)."""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
T = []


def tell(id, story, cards, when, title, at, text, side=150, sources=None, away=95, up=42, picture=None):
    T.append(dict(id=id, story=story, cards=cards.split(), when=when, title=title, at=at, text=text, side=side, sources=sources, away=away, up=up, picture=picture))


# ---------- Stratford ----------
tell('red-flag', 'labour', 'red-flag', 'The 1890s', 'A red flag in the council chamber', [30, 26, -1112], [
    'Arnold Hills of the Thames Ironworks offered the council money for relief work, but at less than the union rate of pay. Will Thorne, a gas worker and councillor, called the unemployed to a mass meeting in Canning Town.',
    'A deputation marched from there to Stratford Town Hall while the council was sitting. Thorne left the chamber to meet the crowd and came back with them. Their leader carried a red flag into the room.'], side=350)
tell('magistrate', 'health', 'magistrate eaten-or-drunk', '1898', 'The magistrate stays at home', [70, 20, -1035], [
    'In November 1898 the magistrate Ernest Baggallay had been ill with typhoid. He blamed the drains of this court house, and refused to come back until they were put right.',
    'Dr Charles Sanders, the health officer, examined the drains with Lewis Angell, the engineer who had designed the building. They found nothing wrong. Another doctor thought that the building could make people ill.',
    'Typhoid, Angell answered, “must be either eaten or drank”. He was right. It is caused by a germ, carried in food and water and on dirty hands.'], side=60)
tell('high-street-flood', 'floods', 'new-year-flood', '1904', 'Two feet of water in the High Street', [-862, 14, 8], [
    'On 30 December 1904 the tide came over the banks, and two feet of water ran down Stratford High Street. It was higher than the flood of 1897. A stone near Three Mills marks the two levels.',
    'The newspapers gave it little space. They were busy with another story that week. West Ham had become famous for its hungry people.'], side=235,
    picture=('flood-1904.webp', 'Our model of the flood, soon after high water. We have found no measurement of this tide, so its height is worked out from the depth in the High Street.', 'A long street of brick houses and workshops with grey water lying across it.'))
tell('channelsea', 'health', 'channelsea', '1855 to 1906', 'Below the river', [-310, 14, -560], [
    'In 1855 a government inspector reported that the houses in Channelsea Street stood “considerably below high-water mark” and had no drains. More than 40 years later there were still almost seven people to a house in this district.',
    'In 1899 the council, now led by Labour, leased the land so that it could pull the old houses down. By 1906 there seem to have been 47 pairs of flats and 11 houses here, with baths. We do not know how many of the old tenants could afford to come back.'], side=130)
tell('clouds', 'howards', 'mill', 'About 1805', 'The man who named the clouds', [-775, 16, -262], [
    'Luke Howard was a Quaker and a chemist. In about 1805 he moved his works to the old City Mills. The building had been a distillery, and it had big rooms, a water wheel and clean water.',
    'Howard is better known today for something else. He gave the clouds the names that we still use, among them cumulus, stratus and cirrus. By 1876 about 250 people worked here, and the firm was best known for quinine.'], side=240, sources=['walker', 'vch', 'crory', 'history-1898'])
tell('nobodys-river', 'floods', 'nobody', '1908', 'The river nobody owned', [-1195, 10, -620], [
    'Factories depended on these back rivers for coal and raw materials. By 1908 mud had choked them, and many could be used only around the highest tides, which came about twice a month. Hardly any water went down the Pudding Mill River, even in a flood.',
    'Barges paid no toll here, so the river board earned nothing from these streams. Its engineer, Charles Tween, wrote that it appeared “to be the duty of no one to dredge them”.'], side=150)
tell('calico', 'marsh', 'calico again', '1747 to 1870', 'Cloth spread on the grass', [-95, 14, -480], [
    'Printed cotton had to be washed in clean running water and bleached in the sun. By 1747 calico printers had 81 acres of marsh between Stratford and the Abbey Mill. In 1811 the trade gave work to 360 people.',
    'By about 1870 the last calico firm had gone, and factories were spreading over the old grounds. Sewage came down the river from the towns above. In a dry summer the river that had washed the cloth was carrying sewage.'], side=140)
tell('teak', 'resources', 'teak', '1899', 'Burma in a railway carriage', [-300, 18, -1590], [
    'The Great Eastern Railway built its carriages here. It used teak for the outside panels, because this hard, oily wood stood up well to rain and smoke.',
    'In 1899 Britain bought about £650,000 worth of teak logs, and Burma supplied 87% of this by value. Britain had completed its conquest of Burma as recently as 1886, after a war that began after a dispute over a British company’s teak.'], side=135, away=130, up=70)

# ---------- Across the Lea ----------
tell('brakes', 'labour', 'brakes walkout', '1888', '“Too far without brakes”', [-1520, 18, -20], [
    'In July 1888 about 1,100 people, most of them women and girls, walked out of this match factory. On the first Saturday socialist speakers urged them to march to Trafalgar Square.',
    '“Too far without brakes,” the women shouted. A brake was a large horse-drawn wagon, often hired for outings. They went back to the factory gates instead and sang for their pay. The register of strikers shows that some of them lived in West Ham.'], side=130)
tell('cholera', 'marsh', 'cholera', '1866', 'Cholera in the water', [-1560, 14, -1010], [
    'In 1866 cholera killed 5,548 people in London, most of them in the East End. The outbreak centred on the districts that drank the water of the East London company, which had reservoirs near here, beside the dirty tidal river.',
    'An inspector found that foul water had got into them, and that the company had broken the law by sending out water without filtering it. He would not say outright that the water had caused the deaths.'], side=130, sources=['book-2', 'blue-plague'])

# ---------- Canning Town, Plaistow and Custom House ----------
tell('ten-to-two', 'floods', 'first-tide', '1875', 'Ten to two in the morning', [75, 14, 1435], [
    'At about 1.50 in the morning of 15 November 1875 the river came over the wall at the town’s wharf in Canning Town. It kept coming for three quarters of an hour.',
    'The water ran into the pumping station that kept the town drained. At half past two it put out the boiler fires, and the engines stopped for seven hours. More than 100 acres were flooded. “What has happened may happen again”, wrote the town’s engineer, Lewis Angell.'], side=215, sources=['angell', 'book-6'],
    picture=('flood-1875.webp', 'Our model of that night at twenty to four, with the pumping station beside the tall chimney. It uses the landscape of the 1890s.', 'Grey flood water stands around a pumping station with a tall chimney, and runs between rows of small houses behind it.'))
tell('mrs-perry', 'marsh', 'tenants', '1855', 'Mrs Perry’s water', [600, 13, 1935], [
    'In 1855 the government sent Alfred Dickens, the brother of the novelist, to look at the homes on this marsh. Tenants in Hallsville told him that they paid extra rent for piped water. Nearly two years later it had not come.',
    'Mrs Perry took hers from a ditch, at the spot where the washhouse drain ran in. In Canning Town, a doctor said, a tenant who complained was given notice to quit. So many people wanted the houses that others soon took them.'], side=200)
tell('miss-cheetham', 'labour', 'cheetham', '1890s', 'Miss Cheetham’s house', [1771, 20, 653], [
    'Women who wanted to live and work among the poor shared a house at 461 Barking Road. Rebecca Cheetham was its chief worker. In 1893 she won a seat on the board of guardians, which ran the workhouse and poor relief. She had no vote in parliamentary elections.',
    'The women ran a sick club, a workroom and a medical mission with women doctors and nurses. In 1894 the mission had so many patients that it had to turn some away.'], side=160)
tell('ice-cream', 'health', 'hundred-and-nine ice-cream', '1901', 'The ice cream shop', [900, 14, 1640], [
    'Somewhere in these streets was an ice cream shop. In May 1901 typhoid broke out in Canning Town, and Dr Charles Sanders questioned 118 patients. In the two weeks before they fell ill, about seven in every ten had bought ice cream at the same shop.',
    'He had 6,000 warnings delivered, one to every house in the area. He did not name the shop in his report, and wrote that it appeared to be “clean and well conducted”. The source, he admitted, “cannot be definitely fixed”.',
    'The dot marks the district, and not the shop.'], side=170, sources=['moh-1901'])
tell('cockles', 'health', 'cockles', '1906', 'Cockles from the stall', [2075, 13, 2180], [
    'In June 1906 typhoid came to Custom House and the Barking Road. Of the 68 people in the first wave, 37 had eaten cockles, small shellfish that were a cheap and popular snack. Some had bought them on Saturday 26 May from a stall at this end of Prince Regent’s Lane.',
    'Cockles feed by straining the water, so they can take in germs from sewage. Dr Charles Sanders wrote to every head teacher and put up posters to warn people.'], side=200)
tell('triangle-camp', 'floods', 'triangle', '1906', 'The Triangle Camp', [2000, 14, -223], [
    'In July 1906 Labour councillors asked the council to lend out its empty land, so that people without work could grow food. The council voted to charge rent instead.',
    'Ben Cunningham, a socialist councillor, led a group of men on to this ground. They put up a tent, called it the Triangle Camp and began to dig. Somebody painted “What will the harvest be?” on the fence. Within a few weeks the police cleared them off.'], side=120)
tell('dinner-time', 'labour', 'custom-house', '1889', 'Dinner time at Custom House', [1848, 17, 2262], [
    'In August 1889 the great dock strike was spreading along the river. The gas workers’ leader, Will Thorne, had spoken at the South Dock gates, standing on a chair borrowed from a coffee shop. Every man there voted to stay out.',
    'By midday he had reached Custom House, as the men were coming out for their dinner. They ate bread and cheese in the public house opposite. Three to five men would share one pot of ale.'], side=200, sources=['thorne-telegram', 'thorne-custom-house'])
tell('coconut-mats', 'resources', 'mats', '1890s', 'The tropics on a doorstep', [1630, 18, 1748], [
    'William Goodacre and Sons made mats and matting here, at Ceylon Mills, from the husks of coconuts. The husk gives a tough brown fibre called coir. The best was said to come from Cochin, on the coast of southern India.',
    'Coir also made ropes for ships, because it was light, it stretched, and it stood up to salt water. A doormat was a small thing, but it carried the tropics to the front doors of London.'], side=200)

# ---------- The docks and Silvertown ----------
tell('coal', 'marsh', 'price', 'The 1850s', 'Seven shillings and sixpence a ton', [1462, 14, 2690], [
    'At the Victoria Dock the firm of William Cory and Son put up hydraulic cranes. They lifted coal out of the ships from north-east England and into river barges.',
    'In the middle of the 1850s coal by sea fell to 7s. 6d. a ton here. Coal by rail still cost 12s. 6d. A small factory on the marsh could now have cheap steam power. Cheap coal was the key factor in turning West Ham into a factory district.'], side=170)
tell('frozen-mutton', 'resources', 'meat', '1882', 'Five hundred frozen sheep', [1850, 16, 2790], [
    'London’s first cold store for frozen meat opened in the Victoria Dock in 1882. The dock company fitted up part of a vault under a warehouse, and a small engine blew cold air into it. At first it held 500 sheep.',
    'That May the ship Dunedin brought the first frozen cargo from New Zealand to London. By 1886 there were 56 cold chambers here, with room for about 44,000 sheep.'], side=345, sources=['critchell'])
tell('giant-loaf', 'labour', 'silvertown-out beaten', '1889', 'A giant loaf', [3085, 20, 3135], [
    'In September 1889 the workers at the rubber and telegraph works struck for higher pay. Will Thorne, the gas workers’ leader, remembered that they came out “as one person, both men and women”. They were out for three months.',
    'The bakers of London were in a dispute of their own, but they sent Silvertown a giant loaf. On 14 November the Salvation Army cut it up and handed it round, with a piece of meat on each slice. The strikers went back in December on the manager’s terms. Many were not taken back at all.'], side=340,
    sources=['thorne-silvertown', 'news-1889-loaf', 'news-1889-end', 'thorne-defeat'])
tell('gutta-percha', 'resources', 'cable', '1900', 'The tree inside the cable', [3215, 20, 3305], [
    'By 1900 this factory had made about 40,000 miles of telegraph cable. Some of it lay on the bed of the sea, and needed a coat that kept out salt water. The best was gutta percha, a gum from forest trees in Malaya, Borneo and Sumatra.',
    'To collect it, people usually cut the whole tree down. A tree about 30 years old gave only two or three pounds of gum. The historian John Tully writes that many millions of trees were destroyed.'], side=200)
tell('dynamite', 'knight', 'glycerine', 'About 1900', 'From soap to dynamite', [1400, 14, 3362], [
    'When fat becomes soap, it gives up a clear, sweet syrup called glycerine. For years soap makers let it run down the drain.',
    'Then chemists found that glycerine and acid make nitroglycerine, the explosive in dynamite. By 1900 this soap works had two glycerine houses. Working at 200 tons of soap a week, it could have supplied enough for about 20 tons of dynamite a week.'], side=205)
tell('explosion', 'knight', 'explosion', '1917', '19 January 1917', [1985, 26, 3275], [
    'In 1915 the government pressed this soda works to purify TNT for the war, among crowded streets. The company was reluctant. A chemist who devised the process remembered warning that the plant would blow up sooner or later. He was told “it was worth the risk”.',
    'On the evening of 19 January 1917 it caught fire and exploded. Sixty-nine people were killed at once and four more died in hospital. Streets of small houses were destroyed.'], side=200)
tell('kauri-gum', 'resources', 'varnish', '1900', 'Gum from a lost forest', [1650, 18, 3248], [
    'Carriages, pianos, floors and ships all needed varnish. At this works one room was for storing gum, and another was for washing it.',
    'Kauri gum came from the great kauri trees of northern New Zealand. Much of it was dug from the ground where forests had stood long before. Māori, British settlers and people from Dalmatia, on the Adriatic, did the digging.'], side=200)

# ---------- Beckton ----------
tell('retorts', 'labour', 'beckton pails eight-hours', 'The 1880s', 'Twelve hours at the retorts', [5545, 24, 1330], [
    'Will Thorne came to work here in the 1880s. The men shovelled coal and coke beside hot retorts, the ovens in which coal was baked to make gas. A shift lasted twelve hours, and Thorne earned 5s. 4d. a day.',
    'Most of the men lived in Poplar or Canning Town, and had nearly four miles to walk home. In 1889, after an order to work extra hours on Sundays, they helped to start a union. The company soon agreed to a day of eight hours, without a strike.'], side=215, sources=['thorne-beckton', 'thorne-sunday', 'thorne-founding', 'thorne-eight', 'time-1890'],
    picture=('beckton-viaduct-1912.webp', 'The viaduct and retort houses at Beckton, in a photograph published by the gas company in 1912. Our model shows the works in the 1890s.', 'Railway tracks on a viaduct run between two rows of long brick buildings with short wide chimneys.'))
tell('seven-hundred-beds', 'labour', 'barracks', '1890', 'Seven hundred beds', [5900, 20, 1900], [
    'In 1890 the gas company got ready for a strike. It built iron barracks inside these works, with bunks and bedding for 700 strike-breakers. It also brought in a machine that the men called the Iron Man.',
    'On 3 October about 700 marines and soldiers paraded at Chatham, ready to come here. Will Thorne, the leader of the gas workers’ union, said that no strike had been planned.',
    'We do not know where in the works the barracks stood.'], side=150,
    picture=('beckton-pier-wyllie.webp', 'The coal pier at Beckton, drawn by W. L. Wyllie in about 1890. Royal Museums Greenwich.', 'A long pier with cranes, seen from the river.'))

# ---------- Forest Gate and the north ----------
tell('mr-matthew', 'health', 'matthew calendar', '1899', 'Mr Matthew’s smelly drains', [1557, 24, -2100], [
    'In 1899 Charles Matthew of Forest Gate wrote to the government about diphtheria, a dangerous infection of the throat. He was sure that he had found the cause: “the offensive stench from the sewer gratings in the roadways”.',
    'Dr Charles Sanders, the health officer, answered with a calendar. People complained about the smells in summer and autumn. Diphtheria was worst in the winter.'], side=95)
tell('spider', 'floods', 'spider', '1905', 'Spider’s dinner', [115, 26, -2690], [
    'A man known as Spider dug railway tunnels. He fell ill and pawned everything, and then the whole family went into the workhouse. His wife saw the children once a month.',
    'Later he walked across London looking for a job. At home in Canning Town he told a newspaper writer how he had lived. Men who were in work gave him some of their dinner, he said. “It’s what you may call a sort of religion.”',
    'This was the workhouse for West Ham and the parishes around it. The writer does not say which one took Spider in.'], side=160, sources=['copping', 'workhouse'])
tell('sixpence-an-hour', 'floods', 'four-days', '1905', 'Sixpence an hour', [1830, 20, -3330], [
    'From December 1905 people without work were paid to dig drains on Wanstead Flats, seven hours a day at sixpence an hour. There were 1,030 men and only 9,430 days of work to share. That was about nine days each in a whole winter.',
    'The drains did help West Ham a little. Rainwater from the Flats had been running down into the town’s sewers, where it had to be pumped out again.'], side=170, sources=['distress-1', 'distress-2'])
tell('lake', 'floods', 'lake', '1907', 'A lake dug by hand', [2323, 18, -3997], [
    'In December 1906, 20 men began to dig a lake at Wanstead Park. They had no other work. By the summer 2,022 men had each taken a turn. They dug out more than 61,000 cubic yards of earth by hand and lined the lake with concrete.',
    'It opened on 6 July 1907. The mayoress raised a flag, and she was given some flint arrowheads that the men had found in the mud.'], side=170, sources=['distress-2', 'distress-3', 'book-6'])

# ---------- Join each to its card and its sources ----------
from math import cos, radians, sin

ASKS = dict(re.findall(r"\n    id: '([\w-]+)',.*?\n    title: '(.*?)',", (ROOT / 'docs/world/starts.js').read_text(), re.S))
out, stories = [], {}
for t in T:
    s = stories.setdefault(t['story'], json.loads((ROOT / f"docs/goods/{t['story']}.json").read_text()))
    stops = [next(x for x in s['stops'] if x['id'] == c) for c in t['cards']]
    allowed = list(dict.fromkeys(k for x in stops for k in x['sources']))
    keys = t['sources'] or allowed
    assert set(keys) <= set(allowed), (t['id'], keys, allowed)
    words = sum(len(p.split()) for p in t['text'])
    assert 45 <= words <= 110, (t['id'], words)
    assert '\u2014' not in json.dumps(t, ensure_ascii=False)
    # Every quotation is one that the longer story prints.
    long = ' '.join(p for x in stops for p in [x['title'], *x['text'], *x.get('more', [])])
    if t['cards'] == ['first-tide']: long += ' '.join(next(x for x in s['stops'] if x['id'] == 'twelve-feet')['text'])
    for q in re.findall('“(.*?)”', ' '.join([t['title'], *t['text']])): assert q.rstrip(',.') in long, (t['id'], q)
    x, y, z = t['at']; a = radians(t['side'])
    out.append({'id': t['id'], 'story': t['story'], 'asks': ASKS[t['story']], 'when': t['when'], 'title': t['title'], 'at': t['at'], 'text': t['text'],
                **({'picture': dict(zip(('file', 'caption', 'alt'), t['picture']))} if t['picture'] else {}),
                'sources': [[s['sources'][k]['citation'], s['sources'][k].get('url')] for k in keys],
                'view': {'position': [round(x + sin(a) * t['away']), round(y + t['up'] - 8), round(z - cos(a) * t['away'])], 'target': [x, max(4, y - 12), z], 'fov': 58}})
assert len({t['id'] for t in out}) == len(out)
text = '[\n' + ',\n'.join(json.dumps(t, ensure_ascii=False) for t in out) + '\n]\n'
path = ROOT / 'docs/world/little.json'
if '--check' in sys.argv: assert path.read_text() == text, 'run scripts/build_little_stories.py'
else: path.write_text(text)
print(len(out), 'little stories,', len(text) // 1024, 'KB,', round(sum(len(' '.join(t['text']).split()) for t in out) / len(out)), 'words on average')
