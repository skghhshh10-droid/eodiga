// 어디가 - 매달 새로 나오는 추천 코스
// 매달 1일 자동 작업이 맨 앞에 새 달 묶음을 추가한다. 지난 묶음은 지우지 않는다(앱의 '지난 추천' 페이지에 남음).
// 형식: { month: "YYYY-MM", headline: "한 줄 소개", templates: [ 템플릿(templates.js의 PREDEFINED_TEMPLATES와 같은 모양) ] }
// 템플릿 추가 필드(선택): theme { c1, c2, emoji } 표지 색·그림, pinNudge [dx, dy] 홈 지도 핀 위치 보정
window.MONTHLY_RECOS = [
 {
  "month": "2026-12",
  "headline": "겨울 바다와 크리스마스",
  "templates": [
   {
    "id": "m202612-yeosu",
    "title": "겨울 밤바다와 굴구이 (여수 2일)",
    "description": "광주에서 KTX·차로 1시간 반, 오동도 동백길과 케이블카 야경, 향일암 바다 전망에 제철 굴구이까지 즐기는 1박 2일",
    "destination": "여수",
    "duration": 2,
    "budget": "medium",
    "style": "relaxing",
    "region": "domestic",
    "theme": {
     "c1": "#1E5AA8",
     "c2": "#9FD3F5",
     "emoji": "🌊"
    },
    "places": [
     {
      "day": 1,
      "id": "ys1_1",
      "name": "여수엑스포역 (KTX)",
      "time": "10:30 - 10:40",
      "lat": 34.7527,
      "lng": 127.7493,
      "category": "transit",
      "description": "광주송정역에서 KTX·SRT로 환승 없이 오거나, 차로 약 1시간 40분.",
      "bookingUrl": ""
     },
     {
      "day": 1,
      "id": "ys1_2",
      "name": "간장게장 전문점 (점심)",
      "time": "11:30 - 12:30",
      "lat": 34.7375,
      "lng": 127.729,
      "category": "restaurant",
      "description": "봉산동 게장골목의 간장게장 백반. 양념게장 대신 간장게장으로 주문하면 맵지 않아요.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EA%B0%84%EC%9E%A5%EA%B2%8C%EC%9E%A5+%EC%A0%84%EB%AC%B8%EC%A0%90",
      "cuisine": "간장게장"
     },
     {
      "day": 1,
      "id": "ys1_3",
      "name": "오동도",
      "time": "13:00 - 14:30",
      "lat": 34.7449,
      "lng": 127.7668,
      "category": "sightseeing",
      "description": "방파제를 건너 동백 숲길과 등대를 도는 섬 산책. 12월이면 이른 동백이 피기 시작해요.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EC%98%A4%EB%8F%99%EB%8F%84"
     },
     {
      "day": 1,
      "id": "ys1_4",
      "name": "여수해상케이블카 (돌산탑승장)",
      "time": "15:00 - 16:00",
      "lat": 34.7337,
      "lng": 127.7404,
      "category": "sightseeing",
      "description": "바다 위를 건너는 케이블카. 해 질 무렵 타면 여수항 노을이 보여요.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EC%97%AC%EC%88%98%ED%95%B4%EC%83%81%EC%BC%80%EC%9D%B4%EB%B8%94%EC%B9%B4+(%EB%8F%8C%EC%82%B0%ED%83%91%EC%8A%B9%EC%9E%A5)"
     },
     {
      "day": 1,
      "id": "ys1_5",
      "name": "이순신광장 & 진남관",
      "time": "16:20 - 17:30",
      "lat": 34.7395,
      "lng": 127.735,
      "category": "sightseeing",
      "description": "거북선 모형이 있는 광장과 국보 진남관을 둘러보는 구도심 산책.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EC%9D%B4%EC%88%9C%EC%8B%A0%EA%B4%91%EC%9E%A5+%26+%EC%A7%84%EB%82%A8%EA%B4%80"
     },
     {
      "day": 1,
      "id": "ys1_6",
      "name": "굴구이 전문점 (저녁)",
      "time": "18:00 - 19:30",
      "lat": 34.738,
      "lng": 127.7385,
      "category": "restaurant",
      "description": "겨울이 제철인 남해 굴을 숯불에 구워 먹는 저녁.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EA%B5%B4%EA%B5%AC%EC%9D%B4+%EC%A0%84%EB%AC%B8%EC%A0%90",
      "cuisine": "굴구이"
     },
     {
      "day": 1,
      "id": "ys1_7",
      "name": "여수 밤바다 & 하멜등대",
      "time": "19:40 - 20:40",
      "lat": 34.7398,
      "lng": 127.7387,
      "category": "sightseeing",
      "description": "돌산대교 조명과 빨간 하멜등대를 보며 종포해양공원을 걷는 야경 산책.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EC%97%AC%EC%88%98+%EB%B0%A4%EB%B0%94%EB%8B%A4+%26+%ED%95%98%EB%A9%9C%EB%93%B1%EB%8C%80"
     },
     {
      "day": 1,
      "id": "ys1_8",
      "name": "돌산 오션뷰 호텔",
      "time": "21:00 - 21:30",
      "lat": 34.7283,
      "lng": 127.7425,
      "category": "hotel",
      "description": "케이블카 돌산 쪽 바다 전망 숙소.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EB%8F%8C%EC%82%B0+%EC%98%A4%EC%85%98%EB%B7%B0+%ED%98%B8%ED%85%94"
     },
     {
      "day": 2,
      "id": "ys2_1",
      "name": "장어탕 전문점 (아침)",
      "time": "08:00 - 09:00",
      "lat": 34.73,
      "lng": 127.741,
      "category": "restaurant",
      "description": "여수식 맑은 장어탕으로 든든한 아침.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EC%9E%A5%EC%96%B4%ED%83%95+%EC%A0%84%EB%AC%B8%EC%A0%90",
      "cuisine": "장어탕"
     },
     {
      "day": 2,
      "id": "ys2_2",
      "name": "향일암",
      "time": "09:40 - 11:30",
      "lat": 34.5917,
      "lng": 127.8036,
      "category": "sightseeing",
      "description": "금오산 바위 틈에 자리한 암자. 남해 바다가 한눈에 내려다보여요.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%ED%96%A5%EC%9D%BC%EC%95%94"
     },
     {
      "day": 2,
      "id": "ys2_3",
      "name": "돌게장 백반 전문점 (점심)",
      "time": "12:00 - 13:00",
      "lat": 34.629,
      "lng": 127.772,
      "category": "restaurant",
      "description": "돌산 갓김치와 함께 나오는 돌게장 백반. 간장 돌게장으로 주문하세요.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EB%8F%8C%EA%B2%8C%EC%9E%A5+%EB%B0%B1%EB%B0%98+%EC%A0%84%EB%AC%B8%EC%A0%90",
      "cuisine": "게장백반"
     },
     {
      "day": 2,
      "id": "ys2_4",
      "name": "돌산 바다 전망 카페",
      "time": "13:30 - 14:30",
      "lat": 34.69,
      "lng": 127.76,
      "category": "cafe",
      "description": "돌산도 해안 도로의 통창 카페에서 겨울 바다 보며 쉬어가기.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EB%8F%8C%EC%82%B0+%EB%B0%94%EB%8B%A4+%EC%A0%84%EB%A7%9D+%EC%B9%B4%ED%8E%98"
     },
     {
      "day": 2,
      "id": "ys2_5",
      "name": "여수엑스포역 (KTX)",
      "time": "15:30 - 15:40",
      "lat": 34.7527,
      "lng": 127.7493,
      "category": "transit",
      "description": "광주로 귀가.",
      "bookingUrl": ""
     }
    ]
   },
   {
    "id": "m202612-gangneung",
    "title": "겨울 동해와 해돋이 (강릉 2일)",
    "description": "경포 해변 해돋이와 안목 커피거리, 오죽헌·선교장 한옥에 초당순두부와 감자옹심이까지 맛보는 겨울 동해 1박 2일",
    "destination": "강릉",
    "duration": 2,
    "budget": "medium",
    "style": "relaxing",
    "region": "domestic",
    "theme": {
     "c1": "#0B4F6C",
     "c2": "#F6C177",
     "emoji": "🌅"
    },
    "places": [
     {
      "day": 1,
      "id": "gn1_1",
      "name": "강릉역 (KTX)",
      "time": "10:30 - 10:40",
      "lat": 37.764,
      "lng": 128.8993,
      "category": "transit",
      "description": "서울역·청량리에서 KTX-이음으로 약 2시간. 광주에서는 용산 환승.",
      "bookingUrl": ""
     },
     {
      "day": 1,
      "id": "gn1_2",
      "name": "초당순두부 전문점 (점심)",
      "time": "11:30 - 12:30",
      "lat": 37.791,
      "lng": 128.914,
      "category": "restaurant",
      "description": "바닷물 간수로 만든 하얀 초당순두부. 짬뽕순두부 말고 맑은 순두부로 주문하세요.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EC%B4%88%EB%8B%B9%EC%88%9C%EB%91%90%EB%B6%80+%EC%A0%84%EB%AC%B8%EC%A0%90",
      "cuisine": "순두부"
     },
     {
      "day": 1,
      "id": "gn1_3",
      "name": "경포대 & 경포호",
      "time": "13:00 - 13:50",
      "lat": 37.7956,
      "lng": 128.8967,
      "category": "sightseeing",
      "description": "호수와 바다를 함께 내려다보는 누각과 호숫가 산책길.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EA%B2%BD%ED%8F%AC%EB%8C%80+%26+%EA%B2%BD%ED%8F%AC%ED%98%B8"
     },
     {
      "day": 1,
      "id": "gn1_4",
      "name": "오죽헌",
      "time": "14:10 - 15:10",
      "lat": 37.7792,
      "lng": 128.8786,
      "category": "sightseeing",
      "description": "율곡 이이가 태어난 집. 검은 대나무 숲과 한옥이 고즈넉해요.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EC%98%A4%EC%A3%BD%ED%97%8C"
     },
     {
      "day": 1,
      "id": "gn1_5",
      "name": "안목해변 커피거리",
      "time": "15:40 - 16:50",
      "lat": 37.7722,
      "lng": 128.9475,
      "category": "cafe",
      "description": "바다 앞 카페가 줄지어 있는 커피거리에서 겨울 바다 감상.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EC%95%88%EB%AA%A9%ED%95%B4%EB%B3%80+%EC%BB%A4%ED%94%BC%EA%B1%B0%EB%A6%AC"
     },
     {
      "day": 1,
      "id": "gn1_6",
      "name": "생선구이 전문점 (저녁)",
      "time": "18:00 - 19:00",
      "lat": 37.753,
      "lng": 128.897,
      "category": "restaurant",
      "description": "동해에서 잡은 고등어·가자미 등을 숯불에 굽는 생선구이 정식.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EC%83%9D%EC%84%A0%EA%B5%AC%EC%9D%B4+%EC%A0%84%EB%AC%B8%EC%A0%90",
      "cuisine": "생선구이"
     },
     {
      "day": 1,
      "id": "gn1_7",
      "name": "강릉중앙시장",
      "time": "19:10 - 20:00",
      "lat": 37.7543,
      "lng": 128.8969,
      "category": "shopping",
      "description": "닭강정·호떡·어묵 고로케 등 간식 쇼핑.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EA%B0%95%EB%A6%89%EC%A4%91%EC%95%99%EC%8B%9C%EC%9E%A5"
     },
     {
      "day": 1,
      "id": "gn1_8",
      "name": "경포 해변 호텔",
      "time": "20:30 - 21:00",
      "lat": 37.804,
      "lng": 128.908,
      "category": "hotel",
      "description": "다음 날 해돋이를 보기 좋은 경포 해변 앞 숙소.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EA%B2%BD%ED%8F%AC+%ED%95%B4%EB%B3%80+%ED%98%B8%ED%85%94"
     },
     {
      "day": 2,
      "id": "gn2_1",
      "name": "경포 해변 해돋이",
      "time": "07:20 - 08:00",
      "lat": 37.8055,
      "lng": 128.908,
      "category": "sightseeing",
      "description": "12월 일출은 7시 30분 무렵. 숙소 앞 해변에서 겨울 해돋이.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EA%B2%BD%ED%8F%AC+%ED%95%B4%EB%B3%80+%ED%95%B4%EB%8F%8B%EC%9D%B4"
     },
     {
      "day": 2,
      "id": "gn2_2",
      "name": "황태해장국 전문점 (아침)",
      "time": "08:10 - 09:00",
      "lat": 37.802,
      "lng": 128.906,
      "category": "restaurant",
      "description": "맑고 담백한 황태해장국으로 몸 녹이는 아침.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%ED%99%A9%ED%83%9C%ED%95%B4%EC%9E%A5%EA%B5%AD+%EC%A0%84%EB%AC%B8%EC%A0%90",
      "cuisine": "황태해장국"
     },
     {
      "day": 2,
      "id": "gn2_3",
      "name": "하슬라아트월드",
      "time": "10:00 - 11:30",
      "lat": 37.7066,
      "lng": 129.0088,
      "category": "sightseeing",
      "description": "바다 언덕 위 조각공원과 미술관. 정동진 바다 전망이 멋져요.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%ED%95%98%EC%8A%AC%EB%9D%BC%EC%95%84%ED%8A%B8%EC%9B%94%EB%93%9C"
     },
     {
      "day": 2,
      "id": "gn2_4",
      "name": "감자옹심이 전문점 (점심)",
      "time": "12:00 - 13:00",
      "lat": 37.756,
      "lng": 128.895,
      "category": "restaurant",
      "description": "감자 반죽을 빚어 끓인 강원도 향토 음식. 맑은 국물이라 순해요.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EA%B0%90%EC%9E%90%EC%98%B9%EC%8B%AC%EC%9D%B4+%EC%A0%84%EB%AC%B8%EC%A0%90",
      "cuisine": "감자옹심이"
     },
     {
      "day": 2,
      "id": "gn2_5",
      "name": "선교장",
      "time": "13:30 - 14:40",
      "lat": 37.7867,
      "lng": 128.8844,
      "category": "sightseeing",
      "description": "300년 넘은 사대부가 한옥. 활래정 연못과 열화당이 볼거리.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EC%84%A0%EA%B5%90%EC%9E%A5"
     },
     {
      "day": 2,
      "id": "gn2_6",
      "name": "강릉역 (KTX)",
      "time": "15:30 - 15:40",
      "lat": 37.764,
      "lng": 128.8993,
      "category": "transit",
      "description": "귀가.",
      "bookingUrl": ""
     }
    ]
   },
   {
    "id": "m202612-jeonju",
    "title": "한옥마을 겨울 산책 (전주 2일)",
    "description": "광주에서 1시간 남짓, 한옥마을·경기전·전동성당을 걷고 비빔밥·한정식·콩나물국밥으로 맛 여행하는 1박 2일",
    "destination": "전주",
    "duration": 2,
    "budget": "low",
    "style": "relaxing",
    "region": "domestic",
    "theme": {
     "c1": "#8C3B2E",
     "c2": "#F3D9B1",
     "emoji": "🏯"
    },
    "places": [
     {
      "day": 1,
      "id": "jj1_1",
      "name": "전주역 (KTX)",
      "time": "10:30 - 10:40",
      "lat": 35.8497,
      "lng": 127.1617,
      "category": "transit",
      "description": "광주송정역에서 KTX로 약 1시간, 차로는 1시간 20분.",
      "bookingUrl": ""
     },
     {
      "day": 1,
      "id": "jj1_2",
      "name": "전주비빔밥 전문점 (점심)",
      "time": "11:30 - 12:30",
      "lat": 35.817,
      "lng": 127.148,
      "category": "restaurant",
      "description": "놋그릇에 담긴 전주비빔밥. 고추장은 따로 달라고 하면 맵지 않게 먹을 수 있어요.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EC%A0%84%EC%A3%BC%EB%B9%84%EB%B9%94%EB%B0%A5+%EC%A0%84%EB%AC%B8%EC%A0%90",
      "cuisine": "비빔밥"
     },
     {
      "day": 1,
      "id": "jj1_3",
      "name": "경기전",
      "time": "13:00 - 13:50",
      "lat": 35.8155,
      "lng": 127.1497,
      "category": "sightseeing",
      "description": "태조 이성계의 어진을 모신 곳. 대숲길이 겨울에도 푸르러요.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EA%B2%BD%EA%B8%B0%EC%A0%84"
     },
     {
      "day": 1,
      "id": "jj1_4",
      "name": "전동성당",
      "time": "14:00 - 14:30",
      "lat": 35.8133,
      "lng": 127.1491,
      "category": "sightseeing",
      "description": "1914년 완공된 로마네스크 양식 성당.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EC%A0%84%EB%8F%99%EC%84%B1%EB%8B%B9"
     },
     {
      "day": 1,
      "id": "jj1_5",
      "name": "전주한옥마을 & 오목대",
      "time": "14:40 - 16:20",
      "lat": 35.8124,
      "lng": 127.1556,
      "category": "sightseeing",
      "description": "700여 채 한옥 골목을 걷고 오목대에 올라 기와지붕 풍경 내려다보기.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EC%A0%84%EC%A3%BC%ED%95%9C%EC%98%A5%EB%A7%88%EC%9D%84+%26+%EC%98%A4%EB%AA%A9%EB%8C%80"
     },
     {
      "day": 1,
      "id": "jj1_6",
      "name": "한옥 전통찻집",
      "time": "16:30 - 17:30",
      "lat": 35.815,
      "lng": 127.153,
      "category": "cafe",
      "description": "온돌방에 앉아 쌍화차·대추차 한 잔.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%ED%95%9C%EC%98%A5+%EC%A0%84%ED%86%B5%EC%B0%BB%EC%A7%91"
     },
     {
      "day": 1,
      "id": "jj1_7",
      "name": "전주 한정식 (저녁)",
      "time": "18:00 - 19:30",
      "lat": 35.818,
      "lng": 127.1505,
      "category": "restaurant",
      "description": "상다리 휘어지는 전라도 한정식 한 상.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EC%A0%84%EC%A3%BC+%ED%95%9C%EC%A0%95%EC%8B%9D",
      "cuisine": "한정식"
     },
     {
      "day": 1,
      "id": "jj1_8",
      "name": "한옥마을 한옥스테이",
      "time": "20:00 - 20:30",
      "lat": 35.8145,
      "lng": 127.154,
      "category": "hotel",
      "description": "온돌방 한옥 숙소에서 하룻밤.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%ED%95%9C%EC%98%A5%EB%A7%88%EC%9D%84+%ED%95%9C%EC%98%A5%EC%8A%A4%ED%85%8C%EC%9D%B4"
     },
     {
      "day": 2,
      "id": "jj2_1",
      "name": "콩나물국밥 전문점 (아침)",
      "time": "08:00 - 09:00",
      "lat": 35.8168,
      "lng": 127.146,
      "category": "restaurant",
      "description": "남부시장식 콩나물국밥. 다진 고추는 빼 달라고 하세요.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EC%BD%A9%EB%82%98%EB%AC%BC%EA%B5%AD%EB%B0%A5+%EC%A0%84%EB%AC%B8%EC%A0%90",
      "cuisine": "콩나물국밥"
     },
     {
      "day": 2,
      "id": "jj2_2",
      "name": "자만벽화마을",
      "time": "09:30 - 10:30",
      "lat": 35.8178,
      "lng": 127.1595,
      "category": "sightseeing",
      "description": "한옥마을 건너편 언덕의 알록달록 벽화 골목.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EC%9E%90%EB%A7%8C%EB%B2%BD%ED%99%94%EB%A7%88%EC%9D%84"
     },
     {
      "day": 2,
      "id": "jj2_3",
      "name": "전주 남부시장",
      "time": "11:00 - 11:50",
      "lat": 35.8165,
      "lng": 127.1455,
      "category": "shopping",
      "description": "전통시장 구경과 수제 초코파이·한과 쇼핑.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EC%A0%84%EC%A3%BC+%EB%82%A8%EB%B6%80%EC%8B%9C%EC%9E%A5"
     },
     {
      "day": 2,
      "id": "jj2_4",
      "name": "떡갈비 전문점 (점심)",
      "time": "12:00 - 13:00",
      "lat": 35.819,
      "lng": 127.147,
      "category": "restaurant",
      "description": "숯불에 구운 달큰한 떡갈비 정식.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EB%96%A1%EA%B0%88%EB%B9%84+%EC%A0%84%EB%AC%B8%EC%A0%90",
      "cuisine": "떡갈비"
     },
     {
      "day": 2,
      "id": "jj2_5",
      "name": "덕진공원",
      "time": "13:30 - 14:30",
      "lat": 35.8475,
      "lng": 127.1215,
      "category": "sightseeing",
      "description": "호수 위 연화교를 건너는 공원 산책.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EB%8D%95%EC%A7%84%EA%B3%B5%EC%9B%90"
     },
     {
      "day": 2,
      "id": "jj2_6",
      "name": "전주역 (KTX)",
      "time": "15:30 - 15:40",
      "lat": 35.8497,
      "lng": 127.1617,
      "category": "transit",
      "description": "광주로 귀가.",
      "bookingUrl": ""
     }
    ]
   },
   {
    "id": "m202612-fukuoka",
    "title": "크리스마스 마켓과 모츠나베 (후쿠오카 3일)",
    "description": "하카타역 크리스마스 마켓(2026.11.7~12.25)과 나카스 일루미네이션, 다자이후 텐만구, 라멘·모츠나베·미즈타키로 채운 2박 3일",
    "destination": "후쿠오카",
    "duration": 3,
    "budget": "medium",
    "style": "relaxing",
    "region": "overseas",
    "theme": {
     "c1": "#C0392B",
     "c2": "#F9E3B4",
     "emoji": "🎄"
    },
    "places": [
     {
      "day": 1,
      "id": "fk1_1",
      "name": "후쿠오카 공항(FUK)",
      "time": "10:30 - 11:15",
      "lat": 33.5859,
      "lng": 130.451,
      "category": "transit",
      "description": "입국 후 지하철 공항선으로 하카타역까지 5분.",
      "bookingUrl": "",
      "move": {
       "mode": "flight",
       "minutes": 85,
       "from": "인천국제공항(ICN)",
       "to": "후쿠오카공항(FUK)",
       "note": "09:00 출발 예상"
      }
     },
     {
      "day": 1,
      "id": "fk1_2",
      "name": "하카타 돈코츠 라멘 전문점 (점심)",
      "time": "11:45 - 12:45",
      "lat": 33.5904,
      "lng": 130.42,
      "category": "restaurant",
      "description": "진한 돼지뼈 국물의 하카타 라멘. 면 익힘은 '후츠우(보통)'로.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%ED%95%98%EC%B9%B4%ED%83%80+%EB%8F%88%EC%BD%94%EC%B8%A0+%EB%9D%BC%EB%A9%98+%EC%A0%84%EB%AC%B8%EC%A0%90",
      "cuisine": "라멘"
     },
     {
      "day": 1,
      "id": "fk1_3",
      "name": "구시다 신사",
      "time": "13:20 - 14:00",
      "lat": 33.5929,
      "lng": 130.4106,
      "category": "sightseeing",
      "description": "하카타의 수호신을 모신 신사. 거대한 야마카사 장식이 전시돼 있어요.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EA%B5%AC%EC%8B%9C%EB%8B%A4+%EC%8B%A0%EC%82%AC"
     },
     {
      "day": 1,
      "id": "fk1_4",
      "name": "캐널시티 하카타",
      "time": "14:10 - 15:50",
      "lat": 33.5897,
      "lng": 130.411,
      "category": "shopping",
      "description": "운하가 흐르는 복합 쇼핑몰. 분수 쇼도 볼거리.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EC%BA%90%EB%84%90%EC%8B%9C%ED%8B%B0+%ED%95%98%EC%B9%B4%ED%83%80"
     },
     {
      "day": 1,
      "id": "fk1_5",
      "name": "하카타역 크리스마스 마켓",
      "time": "16:30 - 17:40",
      "lat": 33.5898,
      "lng": 130.4205,
      "category": "sightseeing",
      "description": "JR 하카타역 앞 광장의 크리스마스 마켓(2026.11.7~12.25, 평일 16시부터). 글뤼바인과 소시지를 맛봐요.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%ED%95%98%EC%B9%B4%ED%83%80%EC%97%AD+%ED%81%AC%EB%A6%AC%EC%8A%A4%EB%A7%88%EC%8A%A4+%EB%A7%88%EC%BC%93"
     },
     {
      "day": 1,
      "id": "fk1_6",
      "name": "모츠나베 전문점 (저녁)",
      "time": "18:00 - 19:30",
      "lat": 33.59,
      "lng": 130.415,
      "category": "restaurant",
      "description": "소곱창과 양배추·부추를 끓인 후쿠오카 명물 전골. 간장·된장 맛으로 고르면 맵지 않아요.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EB%AA%A8%EC%B8%A0%EB%82%98%EB%B2%A0+%EC%A0%84%EB%AC%B8%EC%A0%90",
      "cuisine": "모츠나베"
     },
     {
      "day": 1,
      "id": "fk1_7",
      "name": "나카스 강변 & 일루미네이션",
      "time": "19:45 - 20:45",
      "lat": 33.5925,
      "lng": 130.4045,
      "category": "sightseeing",
      "description": "나카가와 강변 야타이 거리와 후쿠하쿠 데아이 다리 일루미네이션(2026.11.2~2027.1.12, 17~25시).",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EB%82%98%EC%B9%B4%EC%8A%A4+%EA%B0%95%EB%B3%80+%26+%EC%9D%BC%EB%A3%A8%EB%AF%B8%EB%84%A4%EC%9D%B4%EC%85%98"
     },
     {
      "day": 1,
      "id": "fk1_8",
      "name": "하카타역 인근 호텔",
      "time": "21:00 - 21:30",
      "lat": 33.5885,
      "lng": 130.419,
      "category": "hotel",
      "description": "교통이 편한 하카타역 근처 숙소.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%ED%95%98%EC%B9%B4%ED%83%80%EC%97%AD+%EC%9D%B8%EA%B7%BC+%ED%98%B8%ED%85%94"
     },
     {
      "day": 2,
      "id": "fk2_1",
      "name": "일본식 아침 정식 (아침)",
      "time": "08:00 - 09:00",
      "lat": 33.5888,
      "lng": 130.4195,
      "category": "restaurant",
      "description": "밥·된장국·생선구이로 차린 일본식 아침.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EC%9D%BC%EB%B3%B8%EC%8B%9D+%EC%95%84%EC%B9%A8+%EC%A0%95%EC%8B%9D",
      "cuisine": "일식 정식"
     },
     {
      "day": 2,
      "id": "fk2_2",
      "name": "다자이후 텐만구",
      "time": "10:00 - 12:00",
      "lat": 33.5215,
      "lng": 130.5349,
      "category": "sightseeing",
      "description": "학문의 신을 모신 신사. 참배길의 우메가에모치(매화떡)도 꼭.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EB%8B%A4%EC%9E%90%EC%9D%B4%ED%9B%84+%ED%85%90%EB%A7%8C%EA%B5%AC"
     },
     {
      "day": 2,
      "id": "fk2_3",
      "name": "우동 전문점 (점심)",
      "time": "12:10 - 13:10",
      "lat": 33.5195,
      "lng": 130.533,
      "category": "restaurant",
      "description": "후쿠오카식 부드러운 면의 고보텐(우엉튀김) 우동.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EC%9A%B0%EB%8F%99+%EC%A0%84%EB%AC%B8%EC%A0%90",
      "cuisine": "우동"
     },
     {
      "day": 2,
      "id": "fk2_4",
      "name": "오호리 공원",
      "time": "14:30 - 15:30",
      "lat": 33.586,
      "lng": 130.3765,
      "category": "sightseeing",
      "description": "큰 호수를 한 바퀴 도는 산책 공원.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EC%98%A4%ED%98%B8%EB%A6%AC+%EA%B3%B5%EC%9B%90"
     },
     {
      "day": 2,
      "id": "fk2_5",
      "name": "후쿠오카성 터 (마이즈루 공원)",
      "time": "15:40 - 16:30",
      "lat": 33.5845,
      "lng": 130.3832,
      "category": "sightseeing",
      "description": "성벽과 천수대에 올라 시내 전망.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%ED%9B%84%EC%BF%A0%EC%98%A4%EC%B9%B4%EC%84%B1+%ED%84%B0+(%EB%A7%88%EC%9D%B4%EC%A6%88%EB%A3%A8+%EA%B3%B5%EC%9B%90)"
     },
     {
      "day": 2,
      "id": "fk2_6",
      "name": "텐진 쇼핑 거리",
      "time": "16:50 - 17:50",
      "lat": 33.5913,
      "lng": 130.399,
      "category": "shopping",
      "description": "백화점과 지하상가가 이어진 텐진에서 쇼핑.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%ED%85%90%EC%A7%84+%EC%87%BC%ED%95%91+%EA%B1%B0%EB%A6%AC"
     },
     {
      "day": 2,
      "id": "fk2_7",
      "name": "미즈타키 전문점 (저녁)",
      "time": "18:00 - 19:30",
      "lat": 33.5905,
      "lng": 130.4,
      "category": "restaurant",
      "description": "뽀얀 닭 육수에 닭고기와 채소를 끓이는 하카타 향토 전골.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EB%AF%B8%EC%A6%88%ED%83%80%ED%82%A4+%EC%A0%84%EB%AC%B8%EC%A0%90",
      "cuisine": "미즈타키"
     },
     {
      "day": 2,
      "id": "fk2_8",
      "name": "하카타역 인근 호텔",
      "time": "20:00 - 20:30",
      "lat": 33.5885,
      "lng": 130.419,
      "category": "hotel",
      "description": "같은 숙소에서 연박.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%ED%95%98%EC%B9%B4%ED%83%80%EC%97%AD+%EC%9D%B8%EA%B7%BC+%ED%98%B8%ED%85%94"
     },
     {
      "day": 3,
      "id": "fk3_1",
      "name": "규동·정식 아침 (아침)",
      "time": "08:00 - 09:00",
      "lat": 33.5888,
      "lng": 130.4198,
      "category": "restaurant",
      "description": "호텔 근처에서 간단한 일본식 아침.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EA%B7%9C%EB%8F%99%C2%B7%EC%A0%95%EC%8B%9D+%EC%95%84%EC%B9%A8",
      "cuisine": "일식 정식"
     },
     {
      "day": 3,
      "id": "fk3_2",
      "name": "후쿠오카 타워",
      "time": "09:40 - 10:40",
      "lat": 33.5933,
      "lng": 130.3515,
      "category": "sightseeing",
      "description": "234m 전망대에서 하카타만과 시내를 한눈에.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%ED%9B%84%EC%BF%A0%EC%98%A4%EC%B9%B4+%ED%83%80%EC%9B%8C"
     },
     {
      "day": 3,
      "id": "fk3_3",
      "name": "모모치 해변",
      "time": "10:45 - 11:20",
      "lat": 33.5953,
      "lng": 130.3535,
      "category": "sightseeing",
      "description": "인공 해변 산책과 바다 위 마리존 사진 찍기.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EB%AA%A8%EB%AA%A8%EC%B9%98+%ED%95%B4%EB%B3%80"
     },
     {
      "day": 3,
      "id": "fk3_4",
      "name": "텐동 전문점 (점심)",
      "time": "11:50 - 12:50",
      "lat": 33.5895,
      "lng": 130.4185,
      "category": "restaurant",
      "description": "갓 튀긴 새우·채소 튀김을 밥에 올린 텐동.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%ED%85%90%EB%8F%99+%EC%A0%84%EB%AC%B8%EC%A0%90",
      "cuisine": "텐동"
     },
     {
      "day": 3,
      "id": "fk3_5",
      "name": "후쿠오카 공항(FUK)",
      "time": "14:00 - 15:30",
      "lat": 33.5859,
      "lng": 130.451,
      "category": "transit",
      "description": "공항에서 명란·과자 기념품 쇼핑 후 출국.",
      "bookingUrl": ""
     },
     {
      "day": 3,
      "id": "fk3_6",
      "name": "인천국제공항(ICN)",
      "time": "17:00 - 17:30",
      "lat": 37.4602,
      "lng": 126.4407,
      "category": "transit",
      "description": "귀국.",
      "bookingUrl": "",
      "move": {
       "mode": "flight",
       "minutes": 85,
       "from": "후쿠오카공항(FUK)",
       "to": "인천국제공항(ICN)",
       "note": ""
      }
     }
    ]
   },
   {
    "id": "m202612-tainan",
    "title": "따뜻한 겨울 미식 타이난 (타이난 3일)",
    "description": "12월에도 20도 안팎인 대만 옛 수도에서 적감루·안핑 옛거리·치메이 박물관을 돌고 우육탕·단자이면·굴전을 맛보는 2박 3일",
    "destination": "타이난",
    "duration": 3,
    "budget": "low",
    "style": "relaxing",
    "region": "overseas",
    "theme": {
     "c1": "#D9822B",
     "c2": "#FFE8B6",
     "emoji": "🏮"
    },
    "places": [
     {
      "day": 1,
      "id": "tn1_1",
      "name": "가오슝 국제공항(KHH)",
      "time": "11:40 - 12:20",
      "lat": 22.5771,
      "lng": 120.35,
      "category": "transit",
      "description": "입국 후 MRT·대만철도로 타이난역까지 약 1시간.",
      "bookingUrl": "",
      "move": {
       "mode": "flight",
       "minutes": 200,
       "from": "인천국제공항(ICN)",
       "to": "가오슝국제공항(KHH)",
       "note": "09:00 출발 예상(현지 시각 11:20 도착)"
      }
     },
     {
      "day": 1,
      "id": "tn1_2",
      "name": "새우밥 전문점 (점심)",
      "time": "13:20 - 14:10",
      "lat": 22.9935,
      "lng": 120.1985,
      "category": "restaurant",
      "description": "가다랑어 육수로 볶은 타이난식 새우밥(샤런판).",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EC%83%88%EC%9A%B0%EB%B0%A5+%EC%A0%84%EB%AC%B8%EC%A0%90",
      "cuisine": "새우밥"
     },
     {
      "day": 1,
      "id": "tn1_3",
      "name": "적감루",
      "time": "14:30 - 15:30",
      "lat": 22.9975,
      "lng": 120.2026,
      "category": "sightseeing",
      "description": "1653년 네덜란드가 세운 성채 터에 지은 누각.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EC%A0%81%EA%B0%90%EB%A3%A8"
     },
     {
      "day": 1,
      "id": "tn1_4",
      "name": "신농가 옛거리",
      "time": "15:50 - 16:50",
      "lat": 22.9971,
      "lng": 120.1965,
      "category": "sightseeing",
      "description": "청나라 때 상점가를 살린 골목. 작은 카페와 공방이 이어져요.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EC%8B%A0%EB%86%8D%EA%B0%80+%EC%98%9B%EA%B1%B0%EB%A6%AC"
     },
     {
      "day": 1,
      "id": "tn1_5",
      "name": "단자이면 전문점 (저녁)",
      "time": "18:00 - 19:00",
      "lat": 22.9925,
      "lng": 120.1985,
      "category": "restaurant",
      "description": "새우 육수에 고기 소보로를 올린 타이난 명물 국수.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EB%8B%A8%EC%9E%90%EC%9D%B4%EB%A9%B4+%EC%A0%84%EB%AC%B8%EC%A0%90",
      "cuisine": "단자이면"
     },
     {
      "day": 1,
      "id": "tn1_6",
      "name": "화원야시장",
      "time": "19:20 - 20:30",
      "lat": 23.0109,
      "lng": 120.2071,
      "category": "shopping",
      "description": "타이난 최대 야시장(목·토·일 저녁 운영). 요일이 맞지 않으면 다둥야시장으로.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%ED%99%94%EC%9B%90%EC%95%BC%EC%8B%9C%EC%9E%A5"
     },
     {
      "day": 1,
      "id": "tn1_7",
      "name": "타이난 중서구 호텔",
      "time": "21:00 - 21:30",
      "lat": 22.9945,
      "lng": 120.2005,
      "category": "hotel",
      "description": "구시가지를 걸어서 다니기 좋은 숙소.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%ED%83%80%EC%9D%B4%EB%82%9C+%EC%A4%91%EC%84%9C%EA%B5%AC+%ED%98%B8%ED%85%94"
     },
     {
      "day": 2,
      "id": "tn2_1",
      "name": "우육탕 전문점 (아침)",
      "time": "07:30 - 08:30",
      "lat": 22.995,
      "lng": 120.199,
      "category": "restaurant",
      "description": "새벽에 잡은 소고기를 뜨거운 국물로 익혀 먹는 타이난식 아침.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EC%9A%B0%EC%9C%A1%ED%83%95+%EC%A0%84%EB%AC%B8%EC%A0%90",
      "cuisine": "우육탕"
     },
     {
      "day": 2,
      "id": "tn2_2",
      "name": "안핑구바오 (질란디아 요새)",
      "time": "09:30 - 10:30",
      "lat": 23.0015,
      "lng": 120.1606,
      "category": "sightseeing",
      "description": "1624년 네덜란드가 쌓은 대만 최초의 요새.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EC%95%88%ED%95%91%EA%B5%AC%EB%B0%94%EC%98%A4+(%EC%A7%88%EB%9E%80%EB%94%94%EC%95%84+%EC%9A%94%EC%83%88)"
     },
     {
      "day": 2,
      "id": "tn2_3",
      "name": "안핑수옥",
      "time": "10:40 - 11:20",
      "lat": 23.0036,
      "lng": 120.1593,
      "category": "sightseeing",
      "description": "반얀나무 뿌리가 옛 창고를 뒤덮은 신비한 건물.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EC%95%88%ED%95%91%EC%88%98%EC%98%A5"
     },
     {
      "day": 2,
      "id": "tn2_4",
      "name": "굴전 전문점 (점심)",
      "time": "11:40 - 12:40",
      "lat": 23.001,
      "lng": 120.162,
      "category": "restaurant",
      "description": "안핑 옛거리의 굴전(어아젠). 소스는 달콤한 맛이에요.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EA%B5%B4%EC%A0%84+%EC%A0%84%EB%AC%B8%EC%A0%90",
      "cuisine": "굴전"
     },
     {
      "day": 2,
      "id": "tn2_5",
      "name": "치메이 박물관",
      "time": "14:00 - 17:30",
      "lat": 22.9346,
      "lng": 120.226,
      "category": "sightseeing",
      "description": "그리스 신전 같은 건물의 미술·악기 박물관. 12/12·13·19·20(14~22시)엔 '크리스마스 주말' 행사가 열려요.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EC%B9%98%EB%A9%94%EC%9D%B4+%EB%B0%95%EB%AC%BC%EA%B4%80"
     },
     {
      "day": 2,
      "id": "tn2_6",
      "name": "대만 가정식 식당 (저녁)",
      "time": "18:00 - 19:30",
      "lat": 22.99,
      "lng": 120.21,
      "category": "restaurant",
      "description": "루러우판·채소볶음·탕을 곁들인 대만 가정식.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EB%8C%80%EB%A7%8C+%EA%B0%80%EC%A0%95%EC%8B%9D+%EC%8B%9D%EB%8B%B9",
      "cuisine": "대만 가정식"
     },
     {
      "day": 2,
      "id": "tn2_7",
      "name": "타이난 중서구 호텔",
      "time": "20:00 - 20:30",
      "lat": 22.9945,
      "lng": 120.2005,
      "category": "hotel",
      "description": "같은 숙소에서 연박.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%ED%83%80%EC%9D%B4%EB%82%9C+%EC%A4%91%EC%84%9C%EA%B5%AC+%ED%98%B8%ED%85%94"
     },
     {
      "day": 3,
      "id": "tn3_1",
      "name": "대만식 아침 (더우장·딴빙) (아침)",
      "time": "08:00 - 08:45",
      "lat": 22.9952,
      "lng": 120.2012,
      "category": "restaurant",
      "description": "따뜻한 두유와 대만식 계란전병으로 하는 아침.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EB%8C%80%EB%A7%8C%EC%8B%9D+%EC%95%84%EC%B9%A8+(%EB%8D%94%EC%9A%B0%EC%9E%A5%C2%B7%EB%94%B4%EB%B9%99)",
      "cuisine": "대만식 아침"
     },
     {
      "day": 3,
      "id": "tn3_2",
      "name": "하야시 백화점",
      "time": "09:30 - 10:30",
      "lat": 22.9918,
      "lng": 120.2013,
      "category": "shopping",
      "description": "1932년 문을 연 레트로 백화점. 옥상 신사와 대만 기념품.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%ED%95%98%EC%95%BC%EC%8B%9C+%EB%B0%B1%ED%99%94%EC%A0%90"
     },
     {
      "day": 3,
      "id": "tn3_3",
      "name": "타이난 공자묘",
      "time": "10:40 - 11:30",
      "lat": 22.9906,
      "lng": 120.204,
      "category": "sightseeing",
      "description": "1665년 세운 대만 최초의 공자 사당.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%ED%83%80%EC%9D%B4%EB%82%9C+%EA%B3%B5%EC%9E%90%EB%AC%98"
     },
     {
      "day": 3,
      "id": "tn3_4",
      "name": "관차이반 전문점 (점심)",
      "time": "11:40 - 12:30",
      "lat": 22.994,
      "lng": 120.207,
      "category": "restaurant",
      "description": "두툼한 토스트 속에 크림 스튜를 채운 타이난 간식 겸 점심.",
      "bookingUrl": "https://search.naver.com/search.naver?query=%EA%B4%80%EC%B0%A8%EC%9D%B4%EB%B0%98+%EC%A0%84%EB%AC%B8%EC%A0%90",
      "cuisine": "관차이반"
     },
     {
      "day": 3,
      "id": "tn3_5",
      "name": "가오슝 국제공항(KHH)",
      "time": "14:30 - 16:00",
      "lat": 22.5771,
      "lng": 120.35,
      "category": "transit",
      "description": "기차로 공항 이동 후 출국.",
      "bookingUrl": ""
     },
     {
      "day": 3,
      "id": "tn3_6",
      "name": "인천국제공항(ICN)",
      "time": "20:00 - 20:30",
      "lat": 37.4602,
      "lng": 126.4407,
      "category": "transit",
      "description": "귀국(한국 시각).",
      "bookingUrl": "",
      "move": {
       "mode": "flight",
       "minutes": 180,
       "from": "가오슝국제공항(KHH)",
       "to": "인천국제공항(ICN)",
       "note": ""
      }
     }
    ]
   }
  ]
 }
];
