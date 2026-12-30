"""The words and evidence of the New Imperial Saw Mills story. Change the text here and run this file: it writes
docs/goods/imperial-sawmills.json. scripts/check_goods.mjs then checks the figures against the import series."""
import json
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / 'docs' / 'goods'
VIEW = {
    'over': ([-960, 60, 40], [-1080, 4, -90]),
    'stack': ([-998, 9, -92], [-1012, 4, -74]),
    'wharf': ([-972, 9, 14], [-1000, 2.5, -20]),
    'west': ([-1230, 45, -30], [-1080, 4, -90]),
    'north': ([-1040, 40, -220], [-1080, 4, -80]),
    'return': ([-880, 110, 140], [-1090, 4, -100]),
}
TH, PC = 'G. S. Thompson, Up to Date, or the Life of a Lumberman, 1895', 'Picturesque Canada, 1882'
stops, chapter = [], None


def part(name):
    global chapter
    chapter = name


def stop(id, title, scope, text, more, sources, view='over', **extra):
    position, target = VIEW[view]
    for kind in ('plate', 'picture'):
        if kind in extra:
            keys = ('file', 'caption', 'credit', 'alt', 'video')
            extra[kind] = dict(zip(keys, extra[kind]))
            extra[kind]['file'] += '.webp'
    stops.append({'id': id, 'chapter': chapter, 'title': title, 'scope': scope.split(),
                  'view': {'position': position, 'target': target, 'fov': 62},
                  'text': text, 'more': more, 'sources': sources.split(), **extra})


# ------------------------------------------------------------------------------------------------------------------
part('The yard')
stop('yard', 'Whose wood is this?', 'at-works',
     ['This is the New Imperial Saw Mills, on Cook’s Road near Bow Bridge. The Saw-mills Company, Limited, ran it from 1882. Steam engines drove the saws, and steam cranes stood by the water.',
      'You might think that the wood belonged to the mill. Most of it belonged to merchants, who paid the mill to store it and saw it. A reporter who walked round the yard in 1895 saw their names painted on the piles.',
      'So the question to ask of any stack is: whose wood is this, and where was the tree?',
      'The paint is long gone. But for one stack, sold in the summer of 1891, a printed list still gives the answer. This story follows it from this yard to a river in Canada, and into the forest above it.'],
     ['The company took the mill over from D. R. Ratcliff in May 1882. In the same year it advertised its sawing in the Timber Trades Journal.',
      'The insurance plan was drawn in July 1893. The hatched ground is all timber yard.'],
     'goad-f2 ttj-1882-05-13 ttj-1895-02-23',
     picture=('plan-mill', 'The mill on the insurance plan of July 1893.', 'British Library', 'Detail of an insurance plan: a saw mill, stoves and a wide timber yard beside Cook’s Road'),
     next='See what was for sale')
stop('sale', 'Sold in the City', 'through-yard',
     ['Timber was sold by the lot, from a printed list. A buyer might never see the wood before he bid for it. The list told him the ship, the size, the quality and where the stack stood.',
      'This is part of the list for early June 1891. It includes “At the Imperial Saw-mills, Bow Bridge, E.”, with the ship Heathfield, from Quebec, and a name: “Booth’s 1889”.',
      'That was the maker, and the year his mill cut the wood. J. R. Booth owned one of the greatest saw mills in the world, at Ottawa in Canada.',
      'His name is all over this list. About 79,000 of his deals were for sale, at eight London saw mills and two of the docks. They had come in six ships.'],
     ['A deal is a thick plank, three inches by nine or more. The figure of 79,000 is our own count of the lots printed under “Booth’s 1888” and “Booth’s 1889”. It covers one issue of the trade paper, not a year.',
      'The list says only “Booth”, because the trade knew who that was. Three weeks later the journal discussed this sale and “Booth’s 1888 cut”, on the same page as “Mr. J. R. Booth’s new mill, at the Chaudière”.',
      'The journal printed the price and the buyer’s surname beside each lot.'],
     'ttj-1891-06-06 ttj-1891-06-27 ttj-1882-shippers ttj-1891-02-14',
     picture=('sale-1891', 'The list of June 1891: “At the Imperial Saw-mills, Bow Bridge, E.”', 'Timber Trades Journal, 6 June 1891, p. 713', 'Printed list of timber lots, with prices and buyers'),
     next='Find the stack')
stop('stack', 'Booth’s 1889', 'through-yard',
     ['Here are the nine lots that lay in this yard: 6,002 deals of Canadian white pine. Each was three inches thick, eleven inches wide, and twelve or thirteen feet long.',
      'They were fourth quality, a common grade. They sold for about £7 5s. a standard, the measure the trade used. The whole pile was worth around £750.',
      'Buyers named Clark, Lane and Angle took it, on Thursday 4 June. The mill could then saw it for them, to whatever sizes they wanted.',
      'Booth’s deals had neighbours. Pine marked Gilmour and Edwards, two more Canadian lumber firms, lay here in the same weeks. So did cargoes from the ships Osmanli, Gerona and Droningen, all from Quebec.'],
     ['The deals are drawn at true size, in the right number. Their place in the yard is our choice. The brand on the ends, a B in a diamond, is Booth’s mark in the trade directory of 1882.',
      'Nine lots made about 17,000 cubic feet of wood, a little over 100 standards. A standard is 165 cubic feet. The value is our own sum from the prices on the list.',
      'Canadian pine and spruce lay here in other years too. The journal lists deals from Miramichi in April 1893, and fourth quality pine from Quebec in March 1897.'],
     'ttj-1891-06-06 ttj-1891-05-23 ttj-1891-06-13 ttj-1882-shippers ttj-1893-04-01 ttj-1897-03-13', view='stack',
     mark={'text': 'Booth’s deals', 'at': [-1010, 8.5, -76]},
     next='How it reached the yard')

part('Off the ship')
stop('dock', 'On their shoulders', 'through-yard the-trade',
     ['In February 1891, more of Booth’s 1889 pine from the Heathfield was for sale at the Surrey Commercial Docks, across the river in Rotherhithe. Much of London’s softwood came in there, from Canada, Sweden, Russia and Norway.',
      'Men carried it. A deal like the ones at Cook’s Road weighed perhaps 80 pounds. A porter took it on his shoulder from the ship to the stack, and later from the stack to a barge or a van.',
      'One of them was Maurice Scanlaw, aged forty-five, of Read Street, Rotherhithe. On a Wednesday in August 1891 he was loading a van with deals in the Station Yard. He put two on the van, walked back to the stack for more, and fell dead.',
      'The doctor found a burst blood vessel. It was due, he said, to “the violent exertion necessary in carrying heavy weights”.'],
     ['The weight is our own sum, for dry white pine. Wet wood is heavier.',
      'The February list says that the Heathfield’s pine came from Montreal. The June list says Quebec. A ship could load at both.',
      'A merchant wrote to the trade paper in 1882 to complain of the dock porters’ language. In passing he described the yards: girls bringing their fathers’ dinners, and the wives of the barge captains.'],
     'ttj-1891-08-22 ttj-1891-02-14 ttj-1882-02-04', view='stack')
stop('barge', 'Up on the tide', 'at-works the-trade place-like-this',
     ['The deals came to Cook’s Road by barge. Some cargoes never touched the docks at all: they went over the ship’s side into barges in the Thames, and up the Lea on the tide.',
      'The trade paper printed this picture of the wharf in 1895. It ran for about 1,000 feet. A dozen barges might lie here at once, “laden with logs or deals”, and steam cranes moved along it on rails to unload them.',
      'The men who worked the barges were lightermen. After the great dock strike of 1889 they won six shillings for a day of twelve hours, and the same again for a night.',
      'Men in the timber yards of West Ham’s docks were less sure of their pay. A study of 1907 says they did not know “whether their job will last an hour or several months”.'],
     ['The mill lay on a branch of the Lea. In 1896 the paper came back and found “always 6 to 12 barges unloading”.',
      'The study of 1907 describes the yards at the Victoria Dock, two miles from here. A timber porter earned eightpence an hour, more than most dockers, because only strong men could do the work. One man’s accounts for 1905 run from 17s. 6d. a week in some months to two pounds in others.'],
     'ttj-1895-02-23 ttj-1896-02-01 goad-f2 howarth-1907', view='wharf',
     plate=('wharf-1895', 'New Imperial Saw-mills, Bow Bridge, Stratford.', 'Timber Trades Journal, 23 February 1895, p. 300', 'Engraving of a long timber wharf with stacked logs, two steam cranes, a smoking chimney, a line of barges and rafts of logs in the water'),
     next='Why Canadian pine?')

part('Britain’s pine')
SERIES = 'Sawn softwood imported into Britain, 1843 to 1906'
stop('tax', 'Behind a tax', 'into-britain',
     ['Britain grew little of the softwood it used. Each bar here is a year’s imports of sawn pine, spruce and fir.',
      'Ships had carried timber from the Baltic to London for centuries. Then Napoleon’s blockade cut that trade, and Britain put a heavy tax on foreign timber. Wood from its own colonies paid much less. It was worth sailing past Norway to fetch pine from Canada.',
      'In 1843, more than half of Britain’s sawn softwood still came from Canada.',
      'Merchants had put money into Quebec, and whole river valleys lived by the trade. All of it seemed to rest on the tax. Between the 1840s and 1866, step by step, Britain took the tax away.'],
     ['A load is 50 cubic feet. “Canada” means all of British North America, including the Maritimes. The returns count pine, spruce and fir together, so they cannot show white pine alone.',
      'The chart does not count hewn timber: whole logs squared with an axe. That was a great part of the early trade.',
      'Eight years between 1843 and 1899 are missing, because we could not read the ledger or did not trust it. After 1899 the chart has only 1901 and 1906.'],
     'cust-4 trade-returns clifford-castonguay-2022',
     chart={'from': 1843, 'to': 1906, 'year': 1843, 'title': SERIES})
stop('quality', '“Independent of price”', 'into-britain the-trade',
     ['The end of the tax ought to have finished Canadian pine. In March 1851 the government was about to halve the tax on foreign deals. The London brokers Churchill and Sim were not worried.',
      'Buyers now chose Canadian pine, they said, “by preference for quality, independent of price”.',
      'White pine is soft and light, and its grain is even. It was easy to work, so builders of better houses chose it for doors, blinds and the fine carpentry inside. Cheaper houses had Canadian wood in them too.',
      'In 1860 the tax was cut again. Canada still sent almost half of the total. By 1866 the last timber tax had gone, and Canada sent more sawn wood than it had behind the wall.'],
     ['Churchill and Sim sold Canadian timber, so they had a reason to praise it.',
      'They said that Canadian spruce was different: people bought it because it was cheap.',
      'This was truest of the best grades. In 1882 the trade paper wrote that for joinery and panelling, first quality Canadian pine “still carries all before it”. The stack at Cook’s Road was fourth quality, and had to compete on price.'],
     'economist-1851 ttj-1882-07-08 cust-4 clifford-castonguay-2022',
     chart={'from': 1843, 'to': 1871, 'year': 1851, 'title': 'Sawn softwood imported into Britain, 1843 to 1871'})
stop('baltic', 'Sweden takes the lead', 'into-britain',
     ['In the 1860s Britain bought more wood every few years, and most of the extra came from northern Europe. Sweden and Russia opened their state forests to loggers. New railways ran into the woods, and new saw mills were built to cut for export.',
      'By 1871 Sweden was first. Canada was sending about as much as in 1860, but that was now only a quarter of a much bigger total.',
      'Then Canada grew again. By 1883 it sent 70 per cent more than in 1860, with no tax to protect it.',
      'So one supplier did not simply replace another. Britain went on drawing on the old forests while it opened new ones.'],
     ['Canada’s share stayed close to 30 per cent from 1873 to 1883.',
      'Russia at this time included Riga and the ports of Finland.'],
     'cust-4 clifford-castonguay-2022',
     chart={'from': 1857, 'to': 1892, 'year': 1871, 'title': 'Sawn softwood imported into Britain, 1857 to 1892'})
stop('low', 'A bad year', 'into-britain',
     ['Booth’s deals were sold in a bad year for Canada. In 1891 it sent Britain a quarter less sawn wood than in 1890, and its share fell to one load in five. That is the lowest in any year here.',
      'In London the trade paper gave three reasons. Prices were poor. Booth, “who cut more than any other firm”, was building a new mill, and it was not running until too late to cut much that season. And then his men, with thousands of others, had gone on strike.',
      'The fall did not last. In 1897 Canada sent more than in any other year on this chart. Britain was in the middle of a building boom.',
      'But by 1906 Russia was far ahead. To see why one mill could matter so much, we have to go to Ottawa.'],
     ['The strike began in September 1891, three months after the sale of this stack. In June the trouble was too much pine: London held more than twice as much as a year before. One parcel of Booth’s wood sold for about £5 a standard less than it had cost.',
      'The paper reckoned that Britain’s winter stock of pine had fallen by 29,000 standards in two years.'],
     'cust-4 trade-returns ttj-1891-12-05 clifford-castonguay-2022',
     chart={'from': 1883, 'to': 1906, 'year': 1891, 'title': 'Sawn softwood imported into Britain, 1883 to 1906'},
     next='Go to Ottawa')

part('The Chaudière')
stop('falls', 'The big kettle', 'other-end',
     ['The Ottawa River drops forty feet here, into a gorge full of spray. The French called it the Chaudière, the kettle. The Algonquin had always lived in this valley.',
      'In 1800 Philemon Wright, a farmer from Massachusetts, brought settlers here. By 1806 he saw that the great pines of the valley could be sold in Britain.',
      'To the timber trade the falls were first an obstacle and then an engine. By the 1880s the water was dammed, turned and led under a row of saw mills. One visitor called it “a very triumph of triumphant water slavery”.',
      'The capital of Canada stood on the cliff beside them.'],
     ['The Algonquin name for the region is Kichi Zībī. The Crown had made no treaty with the Algonquin for this land. We come back to that.',
      'The engraving leaves out the mills. The same book describes them at length: “everywhere mills”.'],
     'picturesque clifford-huckerby-2025',
     plate=('falls-1882', 'The Chaudière Falls, 1882.', PC, 'Engraving of two people on the rocks below a wide waterfall in a gorge'))
stop('slide', 'Down the slide', 'other-end',
     ['At first the wood came down the river as whole trees, squared with axes. The falls broke it to pieces. So in 1829 the Wrights built a slide: a long wooden channel of rushing water, round the falls and down to the calm river below.',
      'Men rode through it on cribs, rafts of about twenty great logs. Visitors went with them for the thrill. The Prince of Wales did it in 1860.',
      'Press the button and you can ride down it too, in a film made by historians at the University of Saskatchewan with the Canadian Museum of History. Drag the picture to look around.',
      'By the time of our stack this was the older trade. Booth still sent rafts of square timber down the slide, but most of his logs now stopped above the falls. They went into the mill.'],
     ['The film shows the first slide, sixty years before our stack was cut. The engraving shows a later one.',
      'Below the falls, about a hundred cribs were tied into one raft, and it floated on to Quebec with forty or fifty men living aboard.'],
     'wrights-slide picturesque clifford-huckerby-2025',
     plate=('slide-1882', 'A crib of timber running the slide at Ottawa, 1882.', PC, 'Engraving of men riding a raft of squared logs down a narrow wooden channel, with a mill behind',
            {'id': 'RsGMdgJEGIs', 'button': 'Play the 360 film (2 minutes 41 seconds, from YouTube)', 'title': 'The Wrights’ Timber Slide and Timber Colonialism in the Ottawa Valley'}))
stop('mill', 'Booth’s mill', 'other-end',
     ['This is J. R. Booth’s mill at the Chaudière, with the sawn wood waiting in rows of carts. Logs went in from the river at one end and came out as deals at the other. The wood, wrote a reporter for the London trade paper, seemed “to move about by magic”.',
      'Booth came from a farm in Quebec, and began by renting a small mill with one saw. In 1872 his works cut 30 million feet of lumber. In 1892 it cut 140 million, more than any other works in the world.',
      'He did not depend on other people’s logs. He held rights to cut pine over 640,000 acres.',
      'The noise was “absolutely deafening”, a visitor wrote in 1882. The saws ran day and night under electric light. More than a third of the wood went to England, mostly as deals.'],
     ['The photograph was printed in 1897. It was taken before a fire in 1894. Booth had put up a new mill in 1891, with thirteen band saws, so our deals were cut in an older one on the same ground.',
      'The visitor of 1882 was describing the mills at the falls in general. The share that went to England is from 1897: 45 million feet, from a mill that could cut 120 million.',
      'Lumber was measured in board feet: a square foot, one inch thick. By that measure our stack at Cook’s Road was about 206,000 feet. Booth’s mill of 1892 could have cut it in less than a day.'],
     'ttj-1897-02-20 dcb-booth picturesque ttj-1891-05-09',
     plate=('mill-1897', 'General view of J. R. Booth’s mill before the fire.', 'Timber Trades Journal, 20 February 1897, p. xxxiv', 'Photograph from above of a mill yard with rows of horse carts loaded with sawn deals'),
     compare={'title': 'Booth’s mills, lumber cut in a year', 'unit': 'million feet', 'rows': [{'label': '1872', 'value': 30}, {'label': '1892', 'value': 140}]})
stop('hours', 'Six to six', 'other-end',
     ['We know how Booth’s people worked because a Royal Commission asked them. It sat in Ottawa in May 1888, a year before our deals were cut.',
      'Booth’s book-keeper said that 600 or 700 men worked at the mills. The day began at six and ended at six, with an hour for dinner: eleven hours of work. There was a night shift too.',
      'The men who handled deals earned about nine dollars a week. The mill stopped when the river froze. In winter many went up to the forest camps, for about twenty dollars a month and their board.',
      'Before they left, married men brought their wives to the office. A man on twenty dollars might arrange for his wife to draw fifteen.'],
     ['Nine dollars was then a little under two pounds.',
      'Chains dragged the logs up the two ramps from the water. George Thompson, a lumberman whose memoir of 1895 is one of our sources, says that this mill of Booth’s was on the Ottawa River. He does not say where.',
      'The book-keeper was W. Anderson. He put the money in terms of a year: about 400 dollars, he thought, for a mill hand with winter work.'],
     'labor-1889 thompson-1895', view='stack',
     plate=('mill-1895', '“Up to date” saw mill on the Ottawa River, the property of J. R. Booth.', TH, 'Photograph of a gabled saw mill painted with white diamonds, with two log ramps rising from water full of logs'))
stop('boys', 'As young as twelve', 'other-end',
     ['“Perhaps there are boys as young as twelve,” the book-keeper told the Commission. They helped to cut shingles and laths from the waste wood. Most were hired by contractors, so they were not quite Booth’s.',
      'One boy, nearly fourteen, had started when he was twelve and a half. He tended a table where boxes were made, for sixty cents a day. There were boys of eleven and twelve beside him, he said, and some worked all night.',
      'Another had lasted half a day. “I was drawing a big piece of plank and I fell with one leg in a hole,” he said. “I went to make a grab, and I grabbed on to the saw.”',
      'It cut his finger. When he spoke to the Commission he was thirteen, and working at a match factory for forty-five cents a day.'],
     ['The printed report leaves out the boys’ names. The boy with the cut finger spoke French, and his words are the Commission’s translation.',
      'Worse accidents were described at other mills in the city. Joseph Lefebvre lost an arm and a leg when he was twelve. His employer gave him ten dollars, and the workmen collected twenty-five more.'],
     'labor-1889 ttj-1897-02-20', view='stack',
     picture=('platform-1897', 'The loading platform at Booth’s mill. Some of the workers in front look like boys.', 'Timber Trades Journal, 20 February 1897', 'Photograph of workers, some of them small, standing among horse carts and piles of sawn deals'),
     plate=('boys-1889', 'His evidence, as the Commission printed it.', 'Royal Commission on the Relations of Labor and Capital, 1889, p. 1149', 'Printed questions and answers: Is your hand maimed? Yes. How did you come to get hurt? At Booth’s, when I worked a half-day there'))
stop('booth', '“I never paid any attention to it”', 'other-end',
     ['Then the Commission called John R. Booth.',
      'Did boys work for him from half past six in the morning until six at night? “Yes.” Did others work from seven at night until half past five or six the next morning? “Yes; I think so.”',
      'Did he know that by law boys could not work more than sixty hours a week? “No; I cannot say that I do; I never paid any attention to it.”',
      'No inspector had ever told him, he said. The chairman advised him to get a copy of the Act and read it carefully. “I am not aware,” said Booth, “that I have done anything contrary to law.”',
      'Nothing here was hidden. It is all in a government report, printed in 1889, the year on our stack.'],
     ['Ontario’s Factories’ Act of 1884 limited the work of boys and women. The question put to Booth’s book-keeper was whether, at their mill, the law was “a dead letter”. “So far as I know,” he answered, and then said that he was not prepared to call it that.',
      'A modern archivist called Booth “autocratic in the extreme; employees did what they were told or departed”.'],
     'labor-1889 dcb-booth ttj-1897-02-20', view='stack',
     picture=('booth-1897', 'J. R. Booth.', 'Timber Trades Journal, 20 February 1897', 'Portrait of an elderly man with a white beard, in a dark suit'),
     plate=('booth-1889', 'Booth’s answers, as the Commission printed them.', 'Royal Commission on the Relations of Labor and Capital, 1889, p. 1179', 'Printed questions and answers in which Booth says that he never paid any attention to the sixty-hour limit'))
stop('sawdust', 'A river of sawdust', 'other-end',
     ['A saw turns part of every log to dust. The mills at the falls let theirs drop into the river, with bark, edgings and broken slabs.',
      'It lay in banks on the bottom and spread over the water in summer. An engineer hired by the mill owners in 1888 admitted that the “broad expanse of sawdust” spoiled the view. But he found the main channel open.',
      'Antoine Ratté did not agree. He rented out boats at a wharf below the falls, and the waste choked it. In 1885 he took the owners to court, Booth among them. The case went all the way to London, and in 1890 the judges there found for Ratté.',
      'Booth went on tipping sawdust in the river for another ten years or more.'],
     ['Parliament had banned the dumping in 1873. Booth was convicted and fined, and carried on. He stopped only after a fire gave him the chance to rebuild.',
      'The engineer, Sandford Fleming, found one group who would miss the waste. Families along the river gathered the floating wood for their winter fires.'],
     'fleming-1889 ratte-1890 dcb-booth thompson-1895', view='stack',
     plate=('raft-1895', 'The river below the falls, with a raft of Booth’s passing the Parliament Buildings.', TH, 'Photograph of a long timber raft on a wide river below the Parliament Buildings in Ottawa'))
stop('strike', 'The strike', 'other-end',
     ['In 1891 prices were low, and the mill owners cut wages by fifty cents a week. They had also promised a ten-hour day, and it had not come. On Monday 14 September, three months after our sale in London, the men walked out.',
      'Up to 4,000 stopped work, on both sides of the river. One of their leaders was a mill hand, Napoléon Fateux, who told them to keep the peace and stay sober.',
      'The owners called out the militia. Churches and shopkeepers sent food, and more than 200 families were fed each day.',
      'It ended after four weeks, with little won. Then one firm gave back the fifty cents, and others followed. A thousand men or more had already left. The ten-hour day came in 1895.'],
     ['The London trade paper counted “over five weeks”. Work restarted at different mills on different days.',
      'Both sides used force. A striker kicked the match maker E. B. Eddy in the stomach, a mill owner’s relative fired blanks at a crowd, and police used batons.',
      'Most of this account comes from the Historical Society of Ottawa.'],
     'hso-strike dcb-booth ttj-1891-12-05', view='stack',
     plate=('shortage-1891', 'How London heard of it: the shortage of pine explained.', 'Timber Trades Journal, 5 December 1891, p. 526', 'Printed paragraph naming Mr. J. R. Booth, who cut more than any other firm, and the strike of the mill hands, which lasted over five weeks'),
     next='Go up the river')

part('The forest')
stop('land', '“We have not sold our lands”', 'other-end',
     ['The logs came from up the valley, and the valley was Algonquin territory. A royal proclamation of 1763 said that the Crown had to make a treaty before it took such land. It never made one with the Algonquin.',
      'In 1791 Algonquin and Nipissing chiefs told the governor: “we have not sold our lands”. They met another official in 1798, and were still waiting for an answer.',
      'The loggers came all the same, and farmers followed. In 1840 the chiefs petitioned the governor again. “Our hunting grounds are entirely ruined,” they wrote. Timber worth “hundreds of thousands of pounds” was taken from them every year, and “we derived not the least benefit”.',
      'The Algonquin have gone on protesting for more than two centuries. In 2025 a modern treaty was still being negotiated.'],
     ['This stop follows an article by Jim Clifford and Sam Huckerby on the years from 1817 to 1861. It is a history of logging and settlement, drawn largely from colonial records. It does not speak for the Algonquin.',
      'The article gives its last words to Greg Sarazin, a historian and member of the Algonquins of Pikwakanagan First Nation. He tells this history in “220 Years of Broken Promises” (1989).',
      'The map shows places, not boundaries.'],
     'clifford-huckerby-2025',
     plate=('valley', 'The Ottawa valley and the places in this story.', 'Modern outlines and rivers from Natural Earth', 'Map of the Ottawa River from Lake Nipissing to Quebec, with the places in this story'))
stop('ships', 'A cheap bridge', 'other-end into-britain',
     ['Timber is bulky. The ships that carried it to Britain had little to bring back, so they filled their holds with people.',
      'Between 1817 and 1839 newspapers at Quebec counted 334,126 of them, most from Ireland and Britain. They had paid a low fare to sleep where the timber had been.',
      'Many went up the Ottawa. The loggers had cut the roads, and the camps paid well for oats and hay to feed their horses. In winter a farmer could hire out himself and his team.',
      'Logging took the great pines. Farming took the forest. In townships like Westmeath, the new farms cut the Algonquin off from much of their territory. The deals went one way and the settlers came the other.'],
     ['This was fifty years before our stack, but it made the valley that Booth worked in. In 1888 his book-keeper said that the men in the woods were “very largely farmers’ sons”.',
      'In 1835 and 1836 Algonquin chiefs tried to secure a reserve at Allumette Island and in Westmeath. Officials first encouraged them, then withdrew the offer.'],
     'clifford-huckerby-2025 port-of-quebec labor-1889 picturesque',
     plate=('coves-1882', 'Timber coves and a ship loading at Quebec, 1882.', PC, 'Engraving of rafts of timber along a river shore, with a round inset of a sailing ship'))
stop('fell', 'Felling a pine', 'place-like-this',
     ['Pine was cut in winter. A gang like this one worked from first light until dark, with axes and a long saw, in snow.',
      'For most of the century they had wanted only the best. They squared a tree with axes where it fell, and left a quarter or a third of it on the ground as chips. George Thompson, who spent years in the camps, thought that only one pine in three was good enough to touch.',
      'The litter dried. The next summer a spark would set it alight, and the trees they had left burned too.',
      'By 1895 nothing was left behind, he wrote. Crooked logs went to the mill, and men were cutting pines “six inches in diameter”. He thought it wrong.'],
     ['Thompson worked mostly in the Haliburton country, south and west of Booth’s limits.',
      'The loss from squaring is from Clifford and Castonguay. It is a share of the volume of the tree.'],
     'thompson-1895 clifford-castonguay-2022',
     plate=('cutters-1895', 'Shanty foreman and gang of saw log cutters, Spanish River, Ontario.', TH, 'Photograph of four men with axes and a saw at the foot of a large pine in snow'))
stop('shanty', 'The shanty', 'other-end place-like-this',
     ['The men lived in a shanty: one log room for fifty, with a fire in the middle and a hole in the roof. Two men shared their blankets. They slept in their clothes.',
      'Booth had a shanty like that on Lake Nipissing in the 1890s. Thompson photographed the crew on a Sunday. It was the only day, he said, that they saw it in daylight.',
      'Paul Miner had spent thirty-six winters in the woods. In 1888 he told the Commission about the beds. They were branches of balsam: “they are the feathers”. The food was pork, beans, bread and tea. You ate it from your knee.',
      'If you were hurt your pay stopped that day, he said, and you were charged a dollar a day for your board.'],
     ['Miner did not say which firms he meant. He said that small ones often fed their men better than large ones.',
      'He remembered a winter when the food was so bad that the men’s legs swelled and turned black. That sounds like scurvy.',
      'Thompson’s picture of Booth’s shanty is missing from the copy we have used. This one shows a depot of the Gilmour firm, in Algonquin Park. Deals marked “Gilmour” lay at Cook’s Road beside Booth’s, but there was more than one Gilmour firm.'],
     'labor-1889 thompson-1895 ttj-1891-05-23',
     plate=('depot-1895', 'Messrs. Gilmour’s depot shanties, Algonquin Park, Ontario.', TH, 'Photograph of log buildings, horses and a crowd of men in deep snow'))
stop('road', 'A road of ice', 'place-like-this other-end',
     ['When the trees were down, horses took the logs to the water. Men cleared a road, wet it, and let it freeze. Two horses could then draw a mountain. This load was 14,187 feet of lumber, and the crew climbed on top to be photographed with it.',
      'It would have made about a fifteenth of our stack.',
      'Booth went further. He bought the right to cut forest round Lake Nipissing, on the far side of the height of land. Its rivers ran the wrong way.',
      'In the 1880s he built about five miles of railway to carry the logs across. Ten thousand a day could go over it, and float down to his mills. Some of the wood in our stack may have come that way.'],
     ['The champion load was not Booth’s. It belonged to an American firm that cut pine near Sudbury.',
      'Booth’s railway ran from Lake Nipissing to Lake Nosbonsing, and was built between 1884 and 1886. The daily figure is Thompson’s.',
      'Nothing tells us which forest Booth’s 1889 deals were cut in.'],
     'thompson-1895 dcb-booth nosbonsing', plate=('load-1895', 'Mr. T. Pickard’s champion load of saw logs, drawn four miles by the pair of horses.', TH, 'Photograph of about twenty-five men standing on a sleigh piled high with huge logs'))
stop('drive', 'The drive', 'place-like-this',
     ['In April the ice broke, and the logs had to go down on the flood. If the water dropped too soon they were stuck for a year.',
      'River drivers went with them, for weeks, up to the waist or the shoulders in snow water. They walked on the logs, pushed them off the rocks and broke the jams. When a jam let go, a man had seconds to get off it.',
      'It was the most dangerous work in the trade. There was scarcely an old lumberman, Thompson wrote, who had not been saved from drowning by his friends “at least half a dozen times”.',
      'Under this photograph he printed what had happened there. It shows the falls “where John Massalles and several others have met their death”.'],
     ['This is the Gull River, not the Ottawa. It flows south to Lake Ontario.',
      'Paul Miner had been a foreman on the drive. “I would never send a man to do what I was afraid to do myself,” he told the Commission.'],
     'thompson-1895 labor-1889',
     plate=('drive-1895', 'River drivers at the rear of the drive, Gull River, Minden, Ontario.', TH, 'Photograph of about a dozen men with poles, some waist-deep, beside river rapids'))
stop('ball', 'The last of the pine', 'place-like-this other-end',
     ['One night in the 1880s, the lumbermen of Haliburton held a ball. There was music, sparkling wine and Havana cigars. They were celebrating “the removal of the last of the pine”.',
      'On the committee was John Ferguson, Booth’s superintendent in the woods. George Thompson, who helped to plan it, worked for the firm that owned the land. His employers could not believe that every pine had gone, he wrote. They sent men to look, and the men agreed.',
      '“A few years more,” Thompson wrote in 1895, “will practically exterminate the pine forests of Canada.”',
      'He was wrong about that, but not foolish. The forest stayed. What went was the great pine, in one valley after another, and other trees grew where it had stood.'],
     ['Thompson does not date the ball. The last drive from those lands was in about 1886.',
      'He says that some of the finest pine ever sent to Quebec or sawn into deals came from there.',
      'How far logging changed the forest, and how far farming and fire did, is still debated. Clifford and Castonguay argue that logging mostly changed these forests rather than cleared them.'],
     'thompson-1895 clifford-castonguay-2022',
     plate=('falling-1895', 'A pine tree falling, Pickerel River, Ontario.', TH, 'Photograph of a tall pine leaning as it falls in a snowy wood, with a man standing beside it'), next='Back to Bow')

part('Back at Cook’s Road')
stop('kiln', 'The drying kiln', 'at-works through-yard',
     ['This photograph was taken in the yard at Cook’s Road in 1891. It is the only picture of the mill that we have found. The men are not named.',
      'They are standing by a new kiln. Wood fresh from the saw had to dry for months before a joiner could use it. The kiln did it in days, with hot air, steam and a powerful fan.',
      'The planks inside were oak, sycamore and mahogany, for furniture. That December, eight pieces of mahogany lying in the yard were sold, about three tons of it. The list says that it came from Tabasco, in Mexico.',
      'Who cut it, and on whose land, we cannot say. For that stack the trail ends at a word on a list.'],
     ['The kiln was the invention of R. A. Shapland, a cabinet maker of Barnstaple in Devon, who had studied drying rooms in America. The managing director here, F. N. Best, wrote that it “will be a great success”.',
      'The plan of 1893 marks a building in the yard as “Stoves”, near a wing with louvred windows. Both are in the photograph, so the stoves are probably these kilns.'],
     'ttj-1891-05-30 goad-f2 ttj-1891-12-26',
     plate=('kiln-1891', '“Shapland’s patent drying kiln at the Bow Mills”, 1891.', 'Timber Trades Journal, 30 May 1891, p. 668', 'Photograph of workmen beside a brick kiln in a timber yard, with large baulks of timber in front'),
     mark={'text': 'The kiln', 'at': [-1082, 13, -66]})
stop('saws', 'Sawn twice', 'at-works the-trade',
     ['A deal was a half-made thing. It was sawn once in Canada, to a size that packed well in a ship. It was sawn again here, into whatever the buyer needed.',
      'By 1890 few London joiners cut their own wood. It went first to the machine room. A study of London’s trades in the 1890s found “little left that is suitable for beginners to do”. In the worst shops boys sanded and glued, and learned nothing else.',
      'The work was moving the other way too, towards the trees. Sweden, Norway and the United States sent boards already planed, then mouldings, and then whole doors, thousands at a time.',
      'Each step saved the cost of carrying waste across the sea. It also took a day’s work from a man in London.'],
     ['The study is Charles Booth’s Life and Labour of the People in London. He was a Liverpool shipowner. We know of no link between him and J. R. Booth.',
      'London’s saw mills were dangerous too. In March 1882 William Blackmur, who owned a mill in Mare Street, Hackney, was sorting boards with a customer when thirty or forty of them fell and killed him.',
      'In late March 1891 one steamer from Halifax and St John landed 3,033 doors in London. Her name was the Ottawa.'],
     'booth-industry ttj-1891-04-04 castonguay-clifford-london ttj-1882-03-18', view='west')
stop('joiners', 'London’s strike', 'the-trade',
     ['When Booth’s deals were sold here, many of the men who might have used them were not at work. London’s carpenters and joiners had stopped in May. They wanted a shorter week. By June, between 3,000 and 6,000 were out.',
      'The builders brought in carpenters from Holland. They bought joinery ready made from Sweden, and ordered fine hardwood work from the Continent.',
      '“British working men by their present policy are assisting the foreign competition,” said the trade paper, which spoke for the merchants.',
      'In September the mill hands of Ottawa walked out as well. The two strikes stood at the two ends of the same trade, and both asked for shorter hours.'],
     ['The London men asked for a week of 47 hours. In Ottawa they wanted a day of ten hours, which is a week of 60.',
      'The London strike was over by December. The trade paper then blamed it, among other things, for a poor year.'],
     'ttj-1891-04-11 ttj-1891-06-13b ttj-1891-08-01 ttj-1891-12-26b hso-strike', view='north')

part('What came after')
stop('fire', '26 April 1900', 'other-end',
     ['A chimney was faulty in a small house in Hull, across the river from the mills. Before the midday meal its roof was on fire, and a gale was blowing. About one o’clock the fire jumped the Ottawa at the foot of the falls. It caught a stable, and then the piles of lumber.',
      'In eight hours two-thirds of Hull was gone, and the burned ground was three miles long. Seven people died. Fifteen thousand lost their homes, many of them the families of the mills.',
      'Booth lost at least a million dollars, and rebuilt. His neighbours had less to rebuild with.',
      'Money for them came from many places. In London, where so much of the pine had gone, the Lord Mayor raised over 209,000 dollars.'],
     ['The chimney was on what a souvenir book of the fire calls “a little house in the City of Hull”.',
      'Booth’s works had burned in 1893 and 1894, and burned again in 1903, with ten million feet of lumber.'],
     'fire-views fire-relief dcb-booth',
     plate=('fire-1900', 'The fire in Ottawa and Hull at 2 p.m., from Parliament Hill, one mile away.', 'Souvenir Photo Views of the Big Fire, 1900', 'Photograph of a huge bank of black smoke over a city'))
stop('raft', 'The last raft', 'other-end',
     ['These men are eating dinner on a raft of Booth’s, floating on the Ottawa. They would live on it all the way to Quebec, as crews had done since 1806.',
      'In 1908 Booth sent down the last raft of squared timber. By then he was making pulp and paper at the falls as well as boards.',
      'Canada still sent Britain a great deal of sawn wood, about a fifth of what it bought. Russia sent more than a third.',
      'The trade did not stop in 1908. But one way of working on this river had come to its end, a hundred years after it began.'],
     ['Booth opened his pulp mill in 1905.', 'The photograph was printed in 1895. Its caption says that the raft was the property of J. R. Booth.'],
     'thompson-1895 dcb-booth trade-returns',
     plate=('raft-dinner-1895', 'Raftsmen at dinner. The raft is the property of J. R. Booth, Ottawa.', TH, 'Photograph of about forty men eating on a timber raft, some under an open shelter'), next='Return to the yard')

part('The way back')
stop('return', 'What the stack was made of', 'at-works through-yard',
     ['Around the mill stand the streets of Stratford and Bow. Houses like these needed pine for their doors, their floors and their window frames.',
      'This is where the pine went. Once a deal was sawn and painted, nobody could tell where the tree had stood, and nobody who lived behind the door had a reason to ask.',
      'But every deal had a history. A forest that its owners said they had never sold. A gang in the snow, and a man in the river. A boy at a saw. A river full of sawdust. A porter with a plank on his shoulder.',
      'For one stack, in one summer, a printed list still leads back to them.'],
     ['The lines point the way each cargo came. Both are goods that a source places in this yard.'],
     'ttj-1891-06-06 labor-1889 clifford-huckerby-2025 ttj-1891-08-22', view='return', lines=['booth', 'mahogany'])

# ------------------------------------------------------------------------------------------------------------------
TTJ = 'Timber Trades Journal, '
S = {
    'goad-f2': ('Goad insurance plan, July 1893, sheet F2 (British Library)', 'scan'),
    'ttj-1882-02-04': (TTJ + '4 February 1882, p. 65', 'transcription'),
    'ttj-1882-03-18': (TTJ + '18 March 1882, p. 167', 'transcription'),
    'ttj-1882-05-13': (TTJ + '13 May 1882, p. 299', 'scan'),
    'ttj-1882-07-08': (TTJ + '8 July 1882, p. 3', 'scan'),
    'ttj-1882-shippers': ('Trade directory, ' + TTJ + '15 April 1882, p. 227', 'scan'),
    'ttj-1891-02-14': (TTJ + '14 February 1891, p. 137', 'transcription'),
    'ttj-1891-04-04': (TTJ + '4 April 1891, p. 442', 'transcription'),
    'ttj-1891-04-11': (TTJ + '11 April 1891, p. 460', 'transcription'),
    'ttj-1891-05-09': (TTJ + '9 May 1891, p. 573', 'scan'),
    'ttj-1891-05-23': (TTJ + '23 May 1891, p. 649', 'scan'),
    'ttj-1891-05-30': (TTJ + '30 May 1891, p. 668', 'scan'),
    'ttj-1891-06-06': (TTJ + '6 June 1891, pp. 712 to 713', 'scan'),
    'ttj-1891-06-13': (TTJ + '13 June 1891, p. 749', 'scan'),
    'ttj-1891-06-13b': (TTJ + '13 June 1891, p. 728', 'transcription'),
    'ttj-1891-08-01': (TTJ + '1 August 1891, pp. 96 and 107', 'transcription'),
    'ttj-1891-08-22': (TTJ + '22 August 1891, p. 171', 'transcription'),
    'ttj-1891-06-27': (TTJ + '27 June 1891, p. 781', 'transcription'),
    'ttj-1893-04-01': (TTJ + '1 April 1893, p. 347', 'transcription'),
    'ttj-1895-02-23': (TTJ + '23 February 1895, pp. 299 to 300', 'scan'),
    'ttj-1896-02-01': (TTJ + '1 February 1896, pp. 185 to 186', 'scan'),
    'ttj-1897-02-20': (TTJ + '20 February 1897, special issue, pp. xxxiii to xxxv', 'scan'),
    'ttj-1897-03-13': (TTJ + '13 March 1897, p. 348', 'transcription'),
    'ttj-1891-12-05': (TTJ + '5 December 1891, p. 526', 'scan'),
    'ttj-1891-12-26': (TTJ + '26 December 1891, p. 614', 'scan'),
    'ttj-1891-12-26b': (TTJ + '26 December 1891, p. 603', 'transcription'),
    'howarth-1907': ('Edward G. Howarth and Mona Wilson, West Ham: A Study in Social and Industrial Problems (1907), pp. 209 to 211 and 252 to 253', 'transcription', 'https://archive.org/details/westhamstudyinso00oute'),
    'booth-industry': ('Charles Booth, Life and Labour of the People in London, second series, vol. 1 (1903 edition), pp. 101 to 102', 'transcription', 'https://archive.org/details/lifelabourofpeop01boot'),
    'castonguay-clifford-london': ('Stéphane Castonguay and Jim Clifford, “London timber consumption and its hinterland”', 'secondary'),
    'cust-4': ('Customs ledgers of imports, CUST 4, 1843 to 1899 (The National Archives)', 'transcription'),
    'trade-returns': ('Annual Statement of the Trade of the United Kingdom, 1901 and 1906', 'transcription'),
    'economist-1851': ('The Economist, 15 March 1851, p. 296, quoting the circular of Churchill and Sim', 'transcription'),
    'clifford-castonguay-2022': ('Jim Clifford and Stéphane Castonguay, “British ghost acres and environmental changes in the Laurentian forest during the nineteenth century”, Journal of Historical Geography 78 (2022), pp. 126 to 138', 'secondary'),
    'clifford-huckerby-2025': ('Jim Clifford and Sam Huckerby, “Logging and Settlement beyond the Rapids”, Canadian Historical Review 106:3 (2025)', 'secondary', 'https://doi.org/10.3138/chr-2024-0055'),
    'port-of-quebec': ('“A Cheap Bridge: The Port of Quebec, 1817 to 1839”', 'secondary', 'https://jimclifford.ca/quebec/'),
    'wrights-slide': ('“The Wrights’ Timber Slide and Timber Colonialism in the Ottawa Valley”, 360 film, 2024', 'secondary', 'https://www.youtube.com/watch?v=RsGMdgJEGIs'),
    'picturesque': ('G. M. Grant, ed., Picturesque Canada, vol. 1 (1882), pp. 172 to 178 and 228 to 233', 'scan', 'https://archive.org/details/picturesquecanad01gran_0'),
    'thompson-1895': ('George S. Thompson, Up to Date, or the Life of a Lumberman (1895)', 'scan', 'https://archive.org/details/uptodateorlifeof00thom'),
    'nosbonsing': ('“The Nosbonsing and Nipissing Railway”, Colin Churcher’s Railway Pages, with an account from the Canada Lumberman of 1896', 'secondary', 'https://churcher.crcml.org/Articles/Article2014_01.html'),
    'dcb-booth': ('“Booth, John Rudolphus”, Dictionary of Canadian Biography', 'secondary', 'http://www.biographi.ca/en/bio/booth_john_rudolphus_15E.html'),
    'labor-1889': ('Report of the Royal Commission on the Relations of Labor and Capital in Canada, Evidence: Ontario (1889), pp. 1104 to 1107, 1135 to 1136, 1149 to 1152, 1178 to 1179 and 1188 to 1191', 'transcription', 'https://archive.org/details/reportofroyalcom00cana_5'),
    'fleming-1889': ('Sandford Fleming, report on the Ottawa River and mill refuse, January 1889, printed 1895', 'transcription', 'https://archive.org/details/cihm_07119'),
    'ratte-1890': ('Booth v. Ratté (1890), 15 Appeal Cases 188, Privy Council', 'secondary'),
    'hso-strike': ('James Powell, “Strike! En grève!”, Historical Society of Ottawa', 'secondary', 'https://historicalsocietyottawa.ca/publications/ottawa-stories/changes-in-the-city-s-landscape/strike-en-greve'),
    'fire-views': ('Souvenir Photo Views of the Big Fire, Ottawa and Hull (1900)', 'scan', 'https://archive.org/details/cihm_01008'),
    'fire-relief': ('Report of the Ottawa and Hull Fire Relief Fund (1900)', 'transcription', 'https://archive.org/details/cihm_11661'),
}
place = lambda name, lat, lon, precision: {'name': name, 'lat': lat, 'lon': lon, 'precision': precision}
link = lambda order, a, b, mode, standing, sources, note: {'order': order, 'from': a, 'to': b, 'mode': mode, 'standing': standing, 'applies_to': 'this-lot', 'sources': sources.split(), 'note': note}
story = {
    'id': 'imperial-sawmills', 'name': 'New Imperial Saw Mills', 'title': 'Whose wood is this?', 'siteId': '797',
    'question': 'Where was the timber cut?', 'years': [1791, 1908], 'scenery': 'timber-lots',
    'scopes': {
        'at-works': ['At the mill', 'a source names this mill or its company'],
        'through-yard': ['Through this yard', 'goods that lay here but belonged to someone else, or came in the same ship'],
        'the-trade': ['The trade', 'true of London’s timber trade in general; no source ties it to this mill'],
        'into-britain': ['Into Britain', 'national trade figures, not this mill’s'],
        'other-end': ['At the other end', 'the mills, the valley and the people the goods came from'],
        'place-like-this': ['A place like this', 'one well-recorded place, standing for many']},
    'yard': [-1010, 8.5, -76],
    'places': {
        'cooks-road': place('New Imperial Saw Mills, Cook’s Road', 51.531, -0.012, 'site'),
        'london': place('London', 51.5, 0, 'town'),
        'ottawa': place('Chaudière Falls, Ottawa', 45.42, -75.72, 'site'),
        'quebec': place('Quebec', 46.81, -71.21, 'town'),
        'tabasco': place('Tabasco, Mexico', 18.0, -92.9, 'region')},
    'stops': stops,
    'trails': [
        {'id': 'booth', 'goods': 'white pine deals', 'label': 'Booth’s deals from Ottawa', 'owner': 'Not known; sold at auction, June 1891', 'stop': 'mill', 'name_at': 0.06, 'links': [
            link(1, 'ottawa', 'quebec', 'river', 'inferred', 'ttj-1891-06-06 ttj-1882-shippers', 'The list says “Booth’s 1889”, from Quebec. This is J. R. Booth’s mill at Ottawa. In August 1891 barges were carrying his deals down from the mill for the Glasgow market.'),
            link(2, 'quebec', 'london', 'sea', 'printed', 'ttj-1891-06-06', 'Ship Heathfield. The date of the voyage has not been found.'),
            link(3, 'london', 'cooks-road', 'river', 'inferred', 'ttj-1891-06-06 ttj-1895-02-23', 'Deals came to the mill’s wharf by barge.')]},
        {'id': 'mahogany', 'goods': 'mahogany', 'label': 'Mahogany from Tabasco', 'owner': 'Not known; sold at auction, December 1891', 'stop': 'kiln', 'name_at': 0.2, 'links': [
            link(1, 'tabasco', 'cooks-road', 'sea', 'inferred', 'ttj-1891-12-26', 'The list says “Tabasco mahogany”. It heads the lot “ex Sundsvall”, probably the ship. The route is not recorded.')]}],
    'map': {'to': 'london'},
    'chart': {
        'series': 'sawn-softwood.json',
        'origins': {'Canada': '#e24d8b', 'Sweden': '#338ced', 'Russia': '#d28e05', 'Norway': '#00a888', 'United States': '#e76624'},
        'marked_years': [
            {'year': 1843, 'title': 'Behind a tax', 'text': 'Foreign timber pays far more tax than Canadian. More than half of the total comes from Canada.'},
            {'year': 1851, 'title': 'Chosen for quality', 'text': 'The tax on foreign deals is about to be halved. Canada still sends half.'},
            {'year': 1860, 'title': 'The tax is cut again', 'text': 'Canada sends almost half.'},
            {'year': 1871, 'title': 'Sweden takes the lead', 'text': 'Canada sends as much as in 1860, but that is now only about a quarter.'},
            {'year': 1883, 'title': 'Canada holds on', 'text': 'Canada sends 70 per cent more than in 1860, with no tax to protect it.'},
            {'year': 1891, 'title': 'A bad year for pine', 'text': 'Canada’s lowest share in any year here: one load in five. This is the summer when Booth’s deals are sold at Cook’s Road.'},
            {'year': 1897, 'title': 'More than ever', 'text': 'Canada sends more than in any other year here, nearly three times as much as in 1860.'},
            {'year': 1906, 'title': 'Russia in front', 'text': 'More than a third now comes from Russia, whose ports include Riga and those of Finland.'}]},
    'sources': {k: dict(zip(('citation', 'checked', 'url'), v)) for k, v in S.items()},
}
used = {s for x in stops for s in x['sources']} | {s for t in story['trails'] for l in t['links'] for s in l['sources']}
assert used == set(S), used ^ set(S)
(OUT / 'imperial-sawmills.json').write_text(json.dumps(story, ensure_ascii=False, indent=2) + '\n')
words = [sum(len(p.split()) for p in s['text']) for s in stops]
print(len(stops), 'stops;', min(words), 'to', max(words), 'words,', sum(words), 'in all')
print({s['id']: w for s, w in zip(stops, words)})
